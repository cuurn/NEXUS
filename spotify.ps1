# NEXUS Spotify reader. Started by the hub server (spotify_now.py) as:
#   powershell.exe -File spotify.ps1 serve <path for the cover image>
# Prints "ready", then answers one JSON line per command read from stdin:
#   now   -> song, artist, album, playing, position, length, liked, cover version
#   like  -> presses Spotify's "Add to Liked Songs" button (no window switching)
#   shuffle / repeat -> presses Spotify's shuffle / repeat button (Windows media controls as backup)
#   volume N -> sets the volume of Spotify's own audio session in the Windows mixer (0-100)
#   vol -> the current volume (null when Spotify has no audio session)
#   buttons -> lists the button names in Spotify's now-playing bar (for debugging)
# Reads Windows' media session (what the volume flyout shows) and Spotify's
# accessibility tree (button names), the same info a screen reader gets.
param([string]$Mode = 'serve', [string]$ArtPath = '')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::InputEncoding = [System.Text.UTF8Encoding]::new($false)

Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
[void][Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
try { [void][Windows.Media.MediaPlaybackAutoRepeatMode, Windows.Media, ContentType = WindowsRuntime] } catch { }

# ---- per-app volume: the same sliders as in the Windows volume mixer (Core Audio sessions)
$script:volOk = $false
$nxVolCs = @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class NxVol
{
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class MMDeviceEnumeratorCom { }

    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        [PreserveSig] int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
    }

    [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection
    {
        [PreserveSig] int GetCount(out int count);
        [PreserveSig] int Item(int index, out IMMDevice device);
    }

    [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    }

    [Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionManager2
    {
        [PreserveSig] int GetAudioSessionControl(IntPtr a, int b, out IntPtr c);
        [PreserveSig] int GetSimpleAudioVolume(IntPtr a, int b, out IntPtr c);
        [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator sessions);
    }

    [Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionEnumerator
    {
        [PreserveSig] int GetCount(out int count);
        [PreserveSig] int GetSession(int index, out IAudioSessionControl2 session);
    }

    [Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioSessionControl2
    {
        [PreserveSig] int GetState(out int state);
        [PreserveSig] int GetDisplayName(out IntPtr name);
        [PreserveSig] int SetDisplayName(IntPtr name, IntPtr ctx);
        [PreserveSig] int GetIconPath(out IntPtr path);
        [PreserveSig] int SetIconPath(IntPtr path, IntPtr ctx);
        [PreserveSig] int GetGroupingParam(out Guid g);
        [PreserveSig] int SetGroupingParam(ref Guid g, IntPtr ctx);
        [PreserveSig] int RegisterAudioSessionNotification(IntPtr p);
        [PreserveSig] int UnregisterAudioSessionNotification(IntPtr p);
        [PreserveSig] int GetSessionIdentifier(out IntPtr id);
        [PreserveSig] int GetSessionInstanceIdentifier(out IntPtr id);
        [PreserveSig] int GetProcessId(out int pid);
        [PreserveSig] int IsSystemSoundsSession();
        [PreserveSig] int SetDuckingPreference(bool optOut);
    }

    [Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ISimpleAudioVolume
    {
        [PreserveSig] int SetMasterVolume(float level, ref Guid ctx);
        [PreserveSig] int GetMasterVolume(out float level);
        [PreserveSig] int SetMute(bool mute, ref Guid ctx);
        [PreserveSig] int GetMute(out bool mute);
    }

    // every audio session of the process (on every active output device)
    static List<ISimpleAudioVolume> Find(string proc)
    {
        List<ISimpleAudioVolume> res = new List<ISimpleAudioVolume>();
        IMMDeviceEnumerator en = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
        IMMDeviceCollection devs;
        if (en.EnumAudioEndpoints(0, 1, out devs) != 0) return res;      // 0 = playback devices, 1 = active ones
        int nd;
        devs.GetCount(out nd);
        Guid iid = typeof(IAudioSessionManager2).GUID;
        for (int d = 0; d < nd; d++)
        {
            IMMDevice dev;
            if (devs.Item(d, out dev) != 0) continue;
            object o;
            if (dev.Activate(ref iid, 23, IntPtr.Zero, out o) != 0) continue;
            IAudioSessionManager2 mgr = (IAudioSessionManager2)o;
            IAudioSessionEnumerator se;
            if (mgr.GetSessionEnumerator(out se) != 0) continue;
            int ns;
            se.GetCount(out ns);
            for (int i = 0; i < ns; i++)
            {
                IAudioSessionControl2 c;
                if (se.GetSession(i, out c) != 0) continue;
                int pid;
                if (c.GetProcessId(out pid) != 0 || pid == 0) continue;
                string name;
                try { name = Process.GetProcessById(pid).ProcessName; } catch (Exception) { continue; }
                if (!name.Equals(proc, StringComparison.OrdinalIgnoreCase)) continue;
                ISimpleAudioVolume v = c as ISimpleAudioVolume;
                if (v != null) res.Add(v);
            }
        }
        return res;
    }

    // 0..1, or -1 when the app has no audio session right now
    public static float Get(string proc)
    {
        List<ISimpleAudioVolume> l = Find(proc);
        if (l.Count == 0) return -1f;
        float v;
        if (l[0].GetMasterVolume(out v) != 0) return -1f;
        return v;
    }

    // sets every session of the app; returns how many were set (also un-mutes, so the slider always does something)
    public static int Set(string proc, float level)
    {
        List<ISimpleAudioVolume> l = Find(proc);
        Guid ctx = Guid.Empty;
        int n = 0;
        foreach (ISimpleAudioVolume v in l)
        {
            if (v.SetMasterVolume(level, ref ctx) == 0)
            {
                n++;
                if (level > 0f) v.SetMute(false, ref ctx);
            }
        }
        return n;
    }
}
'@
try { Add-Type -TypeDefinition $nxVolCs -ErrorAction Stop; $script:volOk = $true } catch { $script:volErr = $_.Exception.Message }

$script:asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$script:toStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [Type[]]@([Windows.Storage.Streams.IInputStream]))
function Await($op, [Type]$t) {
    $task = $script:asTask.MakeGenericMethod($t).Invoke($null, @($op))
    if (-not $task.Wait(3000)) { throw 'timeout' }
    $task.Result
}

$A = [System.Windows.Automation.AutomationElement]
$script:mgr = $null
$script:bar = $null          # Spotify's "Now playing bar" (cached, found again if it goes stale)
$script:barHwnd = 0
$script:lastKey = ''
$script:artVer = 0
$script:artType = ''
$script:artTries = 0
$script:polls = 0
$script:artHash = ''

function Get-Session {
    if (-not $script:mgr) {
        $script:mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
    }
    foreach ($s in $script:mgr.GetSessions()) { if ($s.SourceAppUserModelId -match 'spotify') { return $s } }
    return $null
}

function Get-WebSession {
    if (-not $script:mgr) {
        $script:mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
    }
    foreach ($s in $script:mgr.GetSessions()) {
        if ($s.SourceAppUserModelId -notmatch '(?i)(chrome|msedge|microsoftedge|brave)') { continue }
        try {
            if ($s.GetPlaybackInfo().PlaybackStatus -ne [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus]::Playing) { continue }
            $props = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
            if (-not [string]::IsNullOrWhiteSpace($props.Title) -and -not [string]::IsNullOrWhiteSpace($props.Artist)) {
                return $s
            }
        } catch { }
    }
    return $null
}

# Spotify's "Now playing bar" (cached, found again if its window changes); $null when Spotify has no window
function Get-Bar {
    $p = Get-Process Spotify -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
    if (-not $p) { $script:bar = $null; return $null }          # minimized to the tray: no window to read
    if (-not $script:bar -or $script:barHwnd -ne $p.MainWindowHandle) {
        $root = $A::FromHandle($p.MainWindowHandle)
        $c = New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, 'Now playing bar')
        $script:bar = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $c)
        $script:barHwnd = $p.MainWindowHandle
        if (-not $script:bar) { return $null }
    }
    return $script:bar
}

# the button next to the song in the now-playing bar:
#   "Add to Liked Songs" = not liked,  "Add to playlist" (green check) / "Remove from Liked Songs" = liked
function Get-LikeButton {
    if (-not (Get-Bar)) { return $null }
    $bc = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
    foreach ($b in $script:bar.FindAll([System.Windows.Automation.TreeScope]::Descendants, $bc)) {
        $n = $b.Current.Name
        if ($n -eq 'Add to Liked Songs' -or $n -eq 'Add to playlist' -or $n -eq 'Remove from Liked Songs') { return $b }
    }
    return $null
}

# a button of the now-playing bar whose name matches a pattern (shuffle / repeat)
function Find-BarButton([string]$pattern) {
    if (-not (Get-Bar)) { return $null }
    $bc = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
    foreach ($b in $script:bar.FindAll([System.Windows.Automation.TreeScope]::Descendants, $bc)) {
        if ($b.Current.Name -match $pattern) { return $b }
    }
    return $null
}

# liked / shuffle / repeat, all read in one pass over the bar's buttons
#   shuffle: 1 on, 0 off   repeat: 0 off, 1 all songs, 2 this song   (null = couldn't read)
#   Spotify names the buttons after what a press does: "Enable shuffle" = it's off now,
#   "Enable repeat" = off, "Enable repeat one" = repeating all, "Disable repeat" = repeating one
function Get-BarState {
    $o = @{ liked = $null; shuffle = $null; repeat = $null }
    try {
        if (-not (Get-Bar)) { return $o }
        $bc = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
        foreach ($b in $script:bar.FindAll([System.Windows.Automation.TreeScope]::Descendants, $bc)) {
            $n = $b.Current.Name
            if ($n -eq 'Add to Liked Songs') { $o.liked = $false }
            elseif ($n -eq 'Add to playlist' -or $n -eq 'Remove from Liked Songs') { $o.liked = $true }
            elseif ($n -match '(?i)shuffle') { $o.shuffle = [int]($n -notmatch '(?i)^enable shuffle$') }
            elseif ($n -match '(?i)repeat') {
                if ($n -match '(?i)^enable repeat$') { $o.repeat = 0 }
                elseif ($n -match '(?i)repeat one') { $o.repeat = 1 }
                else { $o.repeat = 2 }
            }
        }
    } catch { $script:bar = $null }
    return $o
}

function Get-Liked {
    try {
        $b = Get-LikeButton
        if (-not $b) { return $null }
        return ($b.Current.Name -ne 'Add to Liked Songs')
    } catch { $script:bar = $null; return $null }
}

function Save-Art($props) {
    if (-not $ArtPath -or -not $props.Thumbnail) { return }
    $ras = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    # PowerShell can't see WinRT stream members, so call the .NET converter through reflection
    $src = $script:toStream.Invoke($null, @($ras))
    $ms = New-Object System.IO.MemoryStream
    $src.CopyTo($ms); $src.Dispose()
    $bytes = $ms.ToArray()
    if ($bytes.Length -lt 100) { return }
    $md5 = [System.Security.Cryptography.MD5]::Create()
    $h = [BitConverter]::ToString($md5.ComputeHash($bytes))
    if ($h -eq $script:artHash) { return }
    [System.IO.File]::WriteAllBytes($ArtPath, $bytes)
    $script:artHash = $h
    $script:artType = if ($bytes[0] -eq 0x89) { 'image/png' } elseif ($bytes[0] -eq 0xFF) { 'image/jpeg' } else { 'application/octet-stream' }
    $script:artVer++
}

function Get-Now([bool]$WebOnly = $false) {
    $run = [bool](Get-Process Spotify -ErrorAction SilentlyContinue)
    $s = $null
    try { $s = if ($WebOnly) { Get-WebSession } else { Get-Session } } catch { $script:mgr = $null }
    if (-not $s) { return @{ ok = 1; run = [int]$run; has = 0; vol = $(if ($run) { Get-Vol } else { $null }) } }
    $props = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $tl = $s.GetTimelineProperties()
    $pb = $s.GetPlaybackInfo()
    $key = "$($props.Artist)|$($props.Title)|$($props.AlbumTitle)"
    if ($key -ne $script:lastKey) { $script:lastKey = $key; $script:artTries = 40 }
    $script:polls++
    # Spotify can swap the cover several seconds after the title: check on every poll for a good while
    # after a song change (the hub polls faster then), and every 5th check anyway
    # (the hash check skips covers that didn't change)
    if ($script:artTries -gt 0 -or ($script:polls % 5) -eq 0) {
        if ($script:artTries -gt 0) { $script:artTries-- }
        try { Save-Art $props } catch { }
    }
    $at = 0
    try { $at = $tl.LastUpdatedTime.ToUnixTimeMilliseconds() } catch { }
    $st = Get-BarState
    $sh = $st.shuffle; $rp = $st.repeat
    # no Spotify window to read (tray): ask Windows' media controls instead, if Spotify reports it
    if ($null -eq $sh) { try { $v = $pb.IsShuffleActive; if ($null -ne $v) { $sh = [int][bool]$v } } catch { } }
    if ($null -eq $rp) { try { $v = $pb.AutoRepeatMode; if ($null -ne $v) { $rp = @(0, 2, 1)[[int]$v] } } catch { } }
    return @{
        ok = 1; run = 1; has = 1
        title = [string]$props.Title; artist = [string]$props.Artist; album = [string]$props.AlbumTitle
        playing = [int]($pb.PlaybackStatus -eq [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionPlaybackStatus]::Playing)
        pos = [math]::Round($tl.Position.TotalSeconds, 2); dur = [math]::Round($tl.EndTime.TotalSeconds, 2); at = $at
        liked = $st.liked; shuffle = $sh; repeat = $rp; vol = (Get-Vol)
        art = $script:artVer; artType = $script:artType
    }
}

function Do-Like {
    try {
        $b = Get-LikeButton
        if (-not $b) { return @{ done = 'nobutton' } }
        if ($b.Current.Name -ne 'Add to Liked Songs') { return @{ done = 'already' } }
        $b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
        return @{ done = 'liked' }
    } catch { $script:bar = $null; return @{ done = 'error'; error = $_.Exception.Message } }
}

# shuffle / repeat: press Spotify's own button; with no window, Windows' media controls instead
function Do-Toggle([string]$kind) {
    try {
        $b = Find-BarButton $(if ($kind -eq 'shuffle') { '(?i)shuffle' } else { '(?i)repeat' })
        if ($b) { $b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke(); return @{ done = $kind; how = 'button' } }
    } catch { $script:bar = $null }
    try {
        $s = Get-Session
        if ($s) {
            $pb = $s.GetPlaybackInfo()
            if ($kind -eq 'shuffle') {
                $cur = $pb.IsShuffleActive
                if ($null -ne $cur) {
                    $ok = Await ($s.TryChangeShuffleActiveAsync(-not [bool]$cur)) ([bool])
                    if ($ok) { return @{ done = $kind; how = 'media' } }
                }
            } else {
                $cur = $pb.AutoRepeatMode
                if ($null -ne $cur) {
                    $next = @(2, 0, 1)[[int]$cur]          # off -> all songs -> this song -> off  (Windows: 0 none, 1 track, 2 list)
                    $ok = Await ($s.TryChangeAutoRepeatModeAsync([Windows.Media.MediaPlaybackAutoRepeatMode]$next)) ([bool])
                    if ($ok) { return @{ done = $kind; how = 'media' } }
                }
            }
        }
    } catch { $script:mgr = $null }
    return @{ done = 'error'; error = "Couldn't find Spotify's $kind button (is the Spotify window open?)" }
}

function Get-Vol {
    if (-not $script:volOk) { return $null }
    try { $v = [NxVol]::Get('Spotify'); if ($v -lt 0) { return $null }; return [int][math]::Round($v * 100) } catch { return $null }
}

function Do-Volume([double]$pct) {
    if (-not $script:volOk) { return @{ done = 'error'; error = "Volume control isn't available: $($script:volErr)" } }
    try {
        $p = [math]::Max(0, [math]::Min(100, $pct))
        $n = [NxVol]::Set('Spotify', [single]($p / 100))
        if ($n -gt 0) { return @{ done = 'volume'; vol = [int][math]::Round($p) } }
        return @{ done = 'nosession' }
    } catch { return @{ done = 'error'; error = $_.Exception.Message } }
}

# names of the buttons in the now-playing bar, to debug when a button isn't found
function Get-ButtonNames {
    $names = @()
    try {
        if (Get-Bar) {
            $bc = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
            foreach ($b in $script:bar.FindAll([System.Windows.Automation.TreeScope]::Descendants, $bc)) { $names += $b.Current.Name }
        }
    } catch { $script:bar = $null }
    return @{ buttons = $names }
}

# jump to a time in the song: Windows' media controls first, Spotify's own progress slider as backup
function Do-Seek([double]$sec) {
    try {
        $s = Get-Session
        if ($s -and $s.GetPlaybackInfo().Controls.IsPlaybackPositionEnabled) {
            $ok = Await ($s.TryChangePlaybackPositionAsync([long]($sec * 10000000))) ([bool])
            if ($ok) { return @{ done = 'seek'; t = $sec; how = 'media' } }
        }
    } catch { $script:mgr = $null }
    try {
        $null = Get-LikeButton
        if ($script:bar) {
            $c = New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, 'Change progress')
            $sl = $script:bar.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $c)
            if ($sl) {
                $sl.GetCurrentPattern([System.Windows.Automation.RangeValuePattern]::Pattern).SetValue($sec * 1000)
                return @{ done = 'seek'; t = $sec; how = 'slider' }
            }
        }
    } catch { $script:bar = $null; return @{ done = 'error'; error = $_.Exception.Message } }
    return @{ done = 'error'; error = 'Spotify did not accept the jump' }
}

# album + artist links of the playing song (Spotify shows no track link anywhere)
function Get-Links {
    $null = Get-LikeButton                         # finds / refreshes the now-playing bar
    if (-not $script:bar) { return @{ album = ''; artist = '' } }
    $lc = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Hyperlink)
    $out = @{ album = ''; artist = '' }
    foreach ($l in $script:bar.FindAll([System.Windows.Automation.TreeScope]::Descendants, $lc)) {
        try { $v = $l.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch { continue }
        $v = $v -replace '^https?://[^/]*spotify\.com', 'https://open.spotify.com'
        if (-not $out.album -and $v -match '/album/\w+') { $out.album = ($v -replace '\?.*$', '') }
        elseif (-not $out.artist -and $v -match '/artist/\w+') { $out.artist = ($v -replace '\?.*$', '') }
    }
    return $out
}

if ($Mode -ne 'serve') { (Get-Now) | ConvertTo-Json -Compress; exit }
[Console]::Out.WriteLine('ready'); [Console]::Out.Flush()
while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    try {
        $cmd = $line.Trim()
        if ($cmd -match '^seek\s+([\d.]+)$') { $o = Do-Seek ([double]::Parse($Matches[1], [Globalization.CultureInfo]::InvariantCulture)) }
        elseif ($cmd -match '^volume\s+([\d.]+)$') { $o = Do-Volume ([double]::Parse($Matches[1], [Globalization.CultureInfo]::InvariantCulture)) }
        else {
            switch ($cmd) {
                'now'  { $o = Get-Now }
                'webnow' { $o = Get-Now $true }
                'like' { $o = Do-Like }
                'link' { $o = Get-Links }
                'shuffle' { $o = Do-Toggle 'shuffle' }
                'repeat'  { $o = Do-Toggle 'repeat' }
                'buttons' { $o = Get-ButtonNames }
                'vol'     { $o = @{ vol = (Get-Vol) } }
                default { $o = @{ error = 'unknown command' } }
            }
        }
    } catch { $o = @{ ok = 0; error = $_.Exception.Message } }
    [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
}
