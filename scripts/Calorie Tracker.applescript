use scripting additions

property projectDir : "/Users/davidhohnholt/Documents/Projects/calorie-tracker"
property appURL : "http://localhost:5173"
property npmBinDir : "/opt/homebrew/opt/node@22/bin"
property serverPID : missing value
property startedServer : false
property sawBrowserTab : false

on isServerUp()
	try
		set httpCode to do shell script "curl -s -o /dev/null -w '%{http_code}' --max-time 2 " & quoted form of appURL
		return httpCode is "200"
	on error
		return false
	end try
end isServerUp

on startServer()
	set logFile to projectDir & "/dev.log"
	-- Parentheses keep the background operator scoped to npm itself. Without
	-- them, the surrounding shell retains AppleScript's output pipe and this
	-- handler never returns to the line that opens the browser tab.
	set launchCommand to "cd " & quoted form of projectDir & " && export PATH=" & quoted form of npmBinDir & ":$PATH && (nohup npm run dev > " & quoted form of logFile & " 2>&1 </dev/null & echo $!)"
	set serverPID to do shell script launchCommand
	set startedServer to true
end startServer

on waitForServer(maxSeconds)
	set elapsed to 0
	repeat while elapsed < maxSeconds
		if isServerUp() then return true
		delay 1
		set elapsed to elapsed + 1
	end repeat
	return false
end waitForServer

on ensureServer()
	if isServerUp() then return true

	startServer()
	if waitForServer(30) then return true

	stopServer()
	display alert "Calorie Tracker" message "The app server didn't start within 30 seconds. Check dev.log in the project folder for errors." as warning
	return false
end ensureServer

on openAppTab()
	-- Use Launch Services directly so opening the URL works consistently for
	-- the user's chosen default browser, including when this stay-open applet
	-- is reactivated from the Dock.
	do shell script "open " & quoted form of appURL

	repeat 20 times
		if browserHasAppTab() then
			set sawBrowserTab to true
			exit repeat
		end if
		delay 0.25
	end repeat
end openAppTab

on chromiumHasTab(browserName)
	try
		using terms from application "Google Chrome"
			tell application browserName
				if not running then return false
				repeat with browserWindow in windows
					repeat with browserTab in tabs of browserWindow
						if (URL of browserTab starts with appURL) then return true
					end repeat
				end repeat
			end tell
		end using terms from
	end try
	return false
end chromiumHasTab

on browserHasAppTab()
	try
		tell application "Safari"
			if running then
				repeat with browserWindow in windows
					repeat with browserTab in tabs of browserWindow
						if (URL of browserTab starts with appURL) then return true
					end repeat
				end repeat
			end if
		end tell
	end try

	if chromiumHasTab("Google Chrome") then return true
	if chromiumHasTab("Brave Browser") then return true
	return false
end browserHasAppTab

on stopServer()
	if not startedServer or serverPID is missing value then return

	-- Capture the complete descendant list before terminating anything so
	-- npm/concurrently cannot leave an orphaned Vite or Node process behind.
	set stopCommand to "root=" & quoted form of serverPID & "; " & ¬
		"pids=\"$root\"; frontier=\"$root\"; " & ¬
		"while [ -n \"$frontier\" ]; do next=\"\"; for parent in $frontier; do children=$(pgrep -P \"$parent\" 2>/dev/null || true); [ -n \"$children\" ] && next=\"$next $children\"; done; [ -n \"$next\" ] || break; pids=\"$pids $next\"; frontier=\"$next\"; done; " & ¬
		"kill -TERM $pids 2>/dev/null || true; sleep 2; " & ¬
		"for pid in $pids; do kill -0 \"$pid\" 2>/dev/null && kill -KILL \"$pid\" 2>/dev/null || true; done"
	try
		do shell script stopCommand
	end try

	set startedServer to false
	set serverPID to missing value
end stopServer

on run
	if ensureServer() then openAppTab()
end run

on reopen
	if ensureServer() then openAppTab()
end reopen

on idle
	if browserHasAppTab() then
		set sawBrowserTab to true
	else if sawBrowserTab then
		quit
	end if
	return 2
end idle

on quit
	stopServer()
	continue quit
end quit
