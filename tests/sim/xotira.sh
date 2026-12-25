#!/bin/sh
# Og'ir ishdan oldin: bo'sh xotira 3 GB dan kam bo'lsa 1 bilan chiqadi
kb=$(awk '/MemFree/{print $2}' /proc/meminfo)
echo "Bo'sh xotira: $((kb / 1024)) MB"
[ "$kb" -ge 3145728 ] || { echo "TO'XTATILDI: 3 GB dan kam"; exit 1; }
