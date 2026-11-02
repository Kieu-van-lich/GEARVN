@echo off
title SONANCE ARC-01 - Local WebGL Server
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8899 -OpenBrowser
