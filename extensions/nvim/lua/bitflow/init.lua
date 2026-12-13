-- extensions/nvim/lua/bitflow/init.lua — BitFlow in Neovim, on top of the `bitflow` CLI (cli/bitflow.mjs, --json):
-- pick and open a problem, simulate into the quickfix list, submit, run formal checks, and look at waveforms in a
-- floating terminal (`bitflow wave`). The CLI keeps the token (`bitflow login` once, or BITFLOW_TOKEN).
-- Neovim 0.9 or newer. Self-check: nvim --headless -u NONE -l extensions/nvim/tests/run.lua
local M = { opts = { cmd = { "bitflow" }, url = nil } }

local function notify(msg, level) vim.notify("BitFlow: " .. msg, level or vim.log.levels.INFO) end

--- Run the CLI with args in cwd; on_done(code, stdout, stderr) runs on the main loop.
local function run(args, cwd, on_done)
  local out, err = {}, {}
  local cmd = vim.list_extend(vim.deepcopy(M.opts.cmd), args)
  local id = vim.fn.jobstart(cmd, {
    cwd = cwd, stdout_buffered = true, stderr_buffered = true,
    env = M.opts.url and { BITFLOW_URL = M.opts.url } or nil,
    on_stdout = function(_, d) out = d end,
    on_stderr = function(_, d) err = d end,
    on_exit = function(_, code)
      vim.schedule(function() on_done(code, table.concat(out, "\n"), table.concat(err, "\n")) end)
    end,
  })
  if id <= 0 then notify("can't run " .. cmd[1] .. " (set cmd in require('bitflow').setup)", vim.log.levels.ERROR) end
  return id
end

--- JSON from a run, or nil after telling the user what the CLI said.
local function decoded(code, stdout, stderr)
  local ok, data = pcall(vim.json.decode, stdout ~= "" and stdout or "null")
  if ok and type(data) == "table" then return data end
  notify(vim.trim(stderr) ~= "" and (vim.trim(stderr):gsub("^bitflow: ", "")) or ("exit " .. code), vim.log.levels.ERROR)
end

--- The problem folder a path is in (made by :BitflowOpen or `bitflow open`), or nil.
function M.problem(path)
  local mark = vim.fs.find(".bitflow-problem", { upward = true, path = vim.fs.dirname(path) })[1]
  if not mark then return nil end
  local lines = vim.fn.readfile(mark)
  local dir = vim.fs.dirname(mark)
  local kind = vim.trim(lines[2] or "design")
  return { slug = vim.trim(lines[1] or ""), type = kind, dir = dir, design = dir .. "/design.v",
           tb = dir .. "/" .. (kind == "formal" and "harness.v" or "tb.v") }
end

--- Compiler and lint lines (iverilog, Verilator) as quickfix items, with names resolved in dir.
function M.parse(log, dir)
  local items = {}
  for line in (log or ""):gmatch("[^\r\n]+") do
    local sev, file, lnum, col, text = line:match("^%%(%a+)[%w_-]*: ([%w_.-]+%.s?v):(%d+):(%d+): (.+)$")
    if file then
      table.insert(items, { filename = dir .. "/" .. file, lnum = tonumber(lnum), col = tonumber(col), text = text, type = sev == "Error" and "E" or "W" })
    else
      file, lnum, text = line:match("^([%w_.-]+%.s?v):(%d+): (.+)$")
      if file then
        table.insert(items, { filename = dir .. "/" .. file, lnum = tonumber(lnum), text = text, type = text:match("^warning") and "W" or "E" })
      end
    end
  end
  return items
end

--- A waveform in a floating terminal: ← → pan, + - zoom, [ ] cursor, q closes.
function M.wave(file)
  local buf = vim.api.nvim_create_buf(false, true)
  local w, h = math.floor(vim.o.columns * 0.9), math.floor(vim.o.lines * 0.7)
  vim.api.nvim_open_win(buf, true, {
    relative = "editor", width = w, height = h, row = math.floor((vim.o.lines - h) / 2), col = math.floor((vim.o.columns - w) / 2),
    style = "minimal", border = "rounded", title = " " .. vim.fn.fnamemodify(file, ":t") .. " ", title_pos = "center",
  })
  vim.fn.termopen(vim.list_extend(vim.deepcopy(M.opts.cmd), { "wave", file }), {
    env = M.opts.url and { BITFLOW_URL = M.opts.url } or nil,
    on_exit = function() vim.schedule(function() if vim.api.nvim_buf_is_valid(buf) then vim.api.nvim_buf_delete(buf, { force = true }) end end) end,
  })
  vim.cmd.startinsert()
end

function M.open(slug)
  local cwd = vim.fn.getcwd()
  run({ "open", slug }, cwd, function(code, _, stderr)
    local here = M.problem(cwd .. "/" .. slug .. "/design.v")
    if not here then return notify((vim.trim(stderr):gsub("^bitflow: ", "")), vim.log.levels.ERROR) end
    vim.cmd.edit(vim.fn.fnameescape(here.type == "design" and here.design or here.tb))
    if code == 0 then notify("opened " .. slug .. ": README.md has the statement") end
  end)
end

function M.problems()
  run({ "problems", "--json" }, vim.fn.getcwd(), function(...)
    local list = decoded(...)
    if not list then return end
    vim.ui.select(list, {
      prompt = "BitFlow problem",
      format_item = function(p) return string.format("%-7s %s", p.difficulty, p.title) end,
    }, function(p) if p then M.open(p.slug) end end)
  end)
end

--- Simulate the current file (or its problem): messages to the quickfix list, then the waveform.
function M.sim()
  vim.cmd("silent! wall")
  local file = vim.api.nvim_buf_get_name(0)
  local here = M.problem(file)
  local dir = here and here.dir or vim.fs.dirname(file)
  local args = { "sim", "--json" }
  if not here then
    local tb = vim.fs.find(function(name) return name:match("^tb%.s?v$") or name:match("_tb%.s?v$") or name:match("^tb_.*%.s?v$") end, { path = dir, limit = 1 })[1]
    if not tb then return notify("no testbench next to this file (tb.v, *_tb.v or tb_*.v)", vim.log.levels.WARN) end
    args = { "sim", file, "--tb", tb, "--json" }
  end
  notify("simulating…")
  run(args, dir, function(...)
    local r = decoded(...)
    if not r then return end
    local items = M.parse((r.stdout or "") .. "\n" .. (r.stderr or ""), dir)
    vim.fn.setqflist({}, " ", { title = "BitFlow simulation", items = items })
    if #items > 0 then vim.cmd("copen") end
    notify(r.success and "simulation finished" or ("simulation: " .. tostring(r.status)), r.success and vim.log.levels.INFO or vim.log.levels.WARN)
    if type(r.waveFile) == "string" then M.wave(r.waveFile) end
  end)
end

function M.submit()
  vim.cmd("silent! wall")
  local here = M.problem(vim.api.nvim_buf_get_name(0))
  if not here then return notify("submit from a problem's folder (:BitflowOpen)", vim.log.levels.WARN) end
  notify("grading on the hidden tests…")
  run({ "submit", "--json" }, here.dir, function(...)
    local r = decoded(...)
    if not r then return end
    local items = {}
    for _, v in ipairs(r.verdicts or {}) do
      if not v.passed then
        table.insert(items, { filename = here.design, lnum = 1, type = "E", text = v.description .. (type(v.error) == "string" and (": " .. v.error) or "") })
      end
    end
    vim.fn.setqflist({}, " ", { title = "BitFlow submit", items = items })
    if r.accepted then
      notify(string.format("accepted: %d/%d%s", r.passed, r.total, (tonumber(r.xpEarned) or 0) > 0 and (", +" .. r.xpEarned .. " XP") or ""))
    else
      notify(string.format("not accepted yet: %d/%d passed", tonumber(r.passed) or 0, tonumber(r.total) or 0), vim.log.levels.WARN)
      if #items > 0 then vim.cmd("copen") end
    end
  end)
end

--- Formal check of the current file: bmc (default), prove or cover; a failing assertion opens its trace.
function M.formal(mode)
  vim.cmd("silent! wall")
  local file = vim.api.nvim_buf_get_name(0)
  local here = M.problem(file)
  local dir = here and here.dir or vim.fs.dirname(file)
  local design = here and here.type == "formal" and here.design or file
  run({ "formal", design, "--mode", mode or "bmc", "--json" }, dir, function(...)
    local r = decoded(...)
    if not r then return end
    if r.status == "error" then return notify(tostring(r.error), vim.log.levels.ERROR) end
    notify("formal " .. (mode or "bmc") .. ": " .. r.status, r.status == "passed" and vim.log.levels.INFO or vim.log.levels.WARN)
    if type(r.waveFile) == "string" then M.wave(r.waveFile) end
  end)
end

function M.today()
  run({ "today", "--json" }, vim.fn.getcwd(), function(...)
    local t = decoded(...)
    if not t then return end
    local d = t.daily
    local lines = { string.format("Streak: %d day%s", d.streak or 0, d.streak == 1 and "" or "s") }
    if type(d.problem) == "table" then table.insert(lines, "Daily: " .. d.problem.title .. (d.claimedToday and " (done)" or (" (+" .. d.bonusXp .. " XP)"))) end
    if type(t.dueCards) == "number" then table.insert(lines, "Flashcards due: " .. t.dueCards) end
    if type(t.league) == "table" then table.insert(lines, string.format("League: %s, #%d of %d", t.league.tierName, t.league.rank, t.league.of)) end
    notify(table.concat(lines, "\n"))
  end)
end

function M.setup(opts)
  M.opts = vim.tbl_extend("force", M.opts, opts or {})
  if type(M.opts.cmd) == "string" then M.opts.cmd = { M.opts.cmd } end
  local cmd = vim.api.nvim_create_user_command
  cmd("BitflowProblems", M.problems, { desc = "BitFlow: pick a problem to open" })
  cmd("BitflowOpen", function(a) M.open(a.args) end, { nargs = 1, desc = "BitFlow: open a problem by slug" })
  cmd("BitflowSim", M.sim, { desc = "BitFlow: simulate; messages to quickfix, then the waveform" })
  cmd("BitflowSubmit", M.submit, { desc = "BitFlow: submit for grading" })
  cmd("BitflowFormal", function(a) M.formal(a.args ~= "" and a.args or nil) end, {
    nargs = "?", complete = function() return { "bmc", "prove", "cover" } end, desc = "BitFlow: formal check",
  })
  cmd("BitflowWave", function(a) M.wave(a.args ~= "" and a.args or "wave.vcd") end, { nargs = "?", complete = "file", desc = "BitFlow: waveform viewer" })
  cmd("BitflowToday", M.today, { desc = "BitFlow: streak, daily challenge, flashcards, league" })
end

return M
