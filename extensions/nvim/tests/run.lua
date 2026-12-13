-- tests/run.lua: self-check for the Neovim plugin, against tests/fake-bitflow.mjs instead of the real CLI.
-- Run: nvim --headless -u NONE -l extensions/nvim/tests/run.lua   (needs node on PATH)
local here = vim.fs.dirname(vim.fs.normalize(vim.fn.fnamemodify(debug.getinfo(1, "S").source:sub(2), ":p")))   -- absolute: the test cds away
vim.opt.rtp:prepend(vim.fs.dirname(here))
local bitflow = require("bitflow")
bitflow.setup({ cmd = { "node", here .. "/fake-bitflow.mjs" } })

local said = {}
vim.notify = function(msg) table.insert(said, msg) end
local function check(cond, what) if not cond then io.stderr:write("FAIL: " .. what .. "\n" .. table.concat(said, "\n") .. "\n"); os.exit(1) end end
local function heard(pattern) return vim.wait(10000, function()
  for _, m in ipairs(said) do if m:find(pattern) then return true end end
  return false
end, 50) end

for _, c in ipairs({ "BitflowProblems", "BitflowOpen", "BitflowSim", "BitflowSubmit", "BitflowFormal", "BitflowWave", "BitflowToday" }) do
  check(vim.fn.exists(":" .. c) == 2, c .. " is defined")
end

-- The log parser: iverilog and Verilator lines, names resolved in the folder.
local items = bitflow.parse("design.v:3: syntax error\n%Warning-WIDTHTRUNC: tb.v:5:3: Operator ASSIGN expects 1 bits\nrandom line\n", "/p")
check(#items == 2, "two quickfix items")
check(items[1].filename == "/p/design.v" and items[1].lnum == 3 and items[1].type == "E", "iverilog error")
check(items[2].filename == "/p/tb.v" and items[2].lnum == 5 and items[2].col == 3 and items[2].type == "W", "verilator warning")

-- Open a problem in a scratch folder: design.v comes up, the folder is recognised.
local tmp = vim.fn.tempname()
vim.fn.mkdir(tmp, "p")
vim.cmd.cd(tmp)
vim.cmd("BitflowOpen the-first-wire")
check(vim.wait(10000, function() return vim.api.nvim_buf_get_name(0):match("design%.v$") ~= nil end, 50), "design.v opened")
local p = bitflow.problem(vim.api.nvim_buf_get_name(0))
check(p and p.slug == "the-first-wire" and p.type == "design", "problem folder recognised")

-- Simulate: errors into quickfix, the waveform in a floating terminal.
vim.cmd("BitflowSim")
check(vim.wait(10000, function() return #vim.fn.getqflist() == 2 end, 50), "simulation messages in quickfix")
check(vim.fn.getqflist()[1].lnum == 3, "quickfix points at design.v line 3")
local function floating() for _, w in ipairs(vim.api.nvim_list_wins()) do if vim.api.nvim_win_get_config(w).relative ~= "" then return w end end end
check(vim.wait(10000, function() return floating() ~= nil end, 50), "waveform opened in a floating window")
vim.cmd("stopinsert")
local float = floating()   -- the stand-in viewer may already have exited and closed it
if float then pcall(vim.api.nvim_win_close, float, true) end
vim.cmd.edit(vim.fn.fnameescape(p.design))

vim.cmd("BitflowSubmit")
check(heard("not accepted yet: 1/2 passed"), "submit result")
check(vim.wait(10000, function() local q = vim.fn.getqflist(); return #q == 1 and q[1].text:find("in=1") ~= nil end, 50), "failing case in quickfix")

vim.cmd("BitflowFormal prove")
check(heard("formal prove: failed"), "formal result")

vim.cmd("BitflowToday")
check(heard("Streak: 3 days") and heard("League: Silicon, #1 of 5"), "today")

print("nvim plugin: all checks passed")
vim.cmd("qa!")
