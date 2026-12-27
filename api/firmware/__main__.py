import sys

from api.firmware import prepare

print("ready:", prepare(sys.argv[1]))
