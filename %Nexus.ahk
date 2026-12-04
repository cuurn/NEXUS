; ╔══════════════════════════════════════════════════════════════════════╗
; ║  NEXUS v2 - control hub                                 AutoHotkey v2 ║
; ╚══════════════════════════════════════════════════════════════════════╝
;
;  Every keybind can be changed or disabled in the hub (KEYBINDS page).
;  Files next to this script:
;    nexus.ini            settings
;    nexus_snippets.txt   snippets
;    nexus_sessions.ini   playtime log
;    nexus_boot.wav       boot sound
;    nexus_ocr.ps1        text reader used by "copy text from screen"
;
;  Code map (search for the ==== headers):
;    THEMES, SETTINGS, HOTKEYS, SNIPPETS, CAPTURE, OCR, PIN, COLOR, OVERLAY,
;    WINDOWS, ANTI-AFK, SESSIONS, LOCK, SORTER, RENAMER, CLEANER, TOAST, BOOT, HUB, STARTUP
;
;  NOTE for editing: inside "quoted text", write `; instead of ; after a space,
;  otherwise AutoHotkey thinks the rest of the line is a comment.

#Requires AutoHotkey v2.0
#SingleInstance Force
Persistent
SetWorkingDir(A_ScriptDir)
CoordMode("Mouse", "Screen")
CoordMode("Pixel", "Screen")
CoordMode("ToolTip", "Screen")
SetWinDelay(-1)
A_MaxHotkeysPerInterval := 300

global INI      := A_ScriptDir "\nexus.ini"
global SNIPFILE    := A_ScriptDir "\nexus_snippets.txt"
global SESSINI  := A_ScriptDir "\nexus_sessions.ini"
global BOOTWAV  := A_ScriptDir "\nexus_boot.wav"
global OCRPS1   := A_ScriptDir "\nexus_ocr.ps1"
global HS       := ":*?T:"   ; hotstring options: fire instantly, anywhere, send text as-is
global VERSION  := "2.1"
global NX_BUILD := "28"

; ==== THEMES =================================================================
; cyan = main accent, pink = second accent (names kept short for the code)

global Themes := Map(
    "NEON",    {cyan: "00F0FF", pink: "FF2BD6", bg: "07090F", panel: "0C111A", panel2: "121A28", hover: "1A2740", line: "1C2738"},
    "CRIMSON", {cyan: "FF3B4E", pink: "FFA51F", bg: "0B0607", panel: "150B0D", panel2: "201114", hover: "33181D", line: "2E1A1E"},
    "VIOLET",  {cyan: "B26BFF", pink: "3DA5FF", bg: "08070F", panel: "100D1A", panel2: "181428", hover: "271F42", line: "241E38"},
    "MATRIX",  {cyan: "00FF66", pink: "B6FF00", bg: "030805", panel: "07110A", panel2: "0C1A10", hover: "15301D", line: "15281A"},
    "SOLAR",   {cyan: "FFB800", pink: "FF5E3A", bg: "0A0804", panel: "15110A", panel2: "1F190E", hover: "332816", line: "2E2614"},
    "ARCTIC",  {cyan: "7FE7FF", pink: "FFFFFF", bg: "05090C", panel: "0B1218", panel2: "111C25", hover: "1B2D3B", line: "1A2833"},
    "ORBITAL", {cyan: "69E6FF", pink: "FFB45B", bg: "070C13", panel: "0D1722", panel2: "142333", hover: "1C3548", line: "244052"}
)
global ThemeOrder := ["NEON", "CRIMSON", "VIOLET", "MATRIX", "SOLAR", "ARCTIC", "ORBITAL"]

global Clr := {text: "D8E4F0", dim: "5C6B80", ok: "00FF9C", off: "FF3B5C", warn: "FFB800"}

ApplyTheme(name) {
    th := Themes.Has(name) ? Themes[name] : Themes["NEON"]
    for k in ["cyan", "pink", "bg", "panel", "panel2", "hover", "line"]
        Clr.%k% := th.%k%
    try TrayLogo()                    ; tray icon follows the theme
}

; RRGGBB -> BGR integer for GDI
BGR(hex) => (Integer("0x" SubStr(hex, 5, 2)) << 16) | (Integer("0x" SubStr(hex, 3, 2)) << 8) | Integer("0x" SubStr(hex, 1, 2))

; ==== SETTINGS ===============================================================

global Actions := [
    {id: "hub",         name: "Open / close hub",            def: "^!h",           fn: (*) => ToggleHub()},
    {id: "master",      name: "Master switch (everything)",  def: "^!F12",         fn: (*) => ToggleMaster()},
    {id: "shot_region", name: "Screenshot - region",         def: "PrintScreen",   fn: (*) => ShotRegion()},
    {id: "shot_full",   name: "Screenshot - full screen",    def: "^PrintScreen",  fn: (*) => ShotFull()},
    {id: "shot_window", name: "Screenshot - active window",  def: "!PrintScreen",  fn: (*) => ShotWindow()},
    {id: "shot_scroll", name: "Screenshot - scrolling (tall page)", def: "^+PrintScreen", fn: (*) => ShotScroll()},
    {id: "pin",         name: "Pin screenshot on screen",    def: "+PrintScreen",  fn: (*) => PinRegion()},
    {id: "ocr",         name: "Copy text from screen",       def: "^!x",           fn: (*) => OcrRegion()},
    {id: "translate",   name: "Translate text on screen",    def: "^!y",           fn: (*) => TranslateRegion()},
    {id: "qr_read",     name: "Read QR code on screen",      def: "",              fn: (*) => QrRead()},
    {id: "tts",         name: "Text to speech (type, it's said in your mic)", def: "", fn: (*) => TtsPrompt()},
    {id: "ses_reset",   name: "Reset session timer",         def: "",              fn: (*) => SesReset()},
    {id: "color",       name: "Color picker",                def: "^!c",           fn: (*) => ColorPickStart()},
    {id: "overlay",     name: "Toggle gaming overlay",       def: "^!o",           fn: (*) => ToggleOverlay()},
    {id: "ontop",       name: "Always on top (active window)", def: "^!t",         fn: (*) => ToggleOnTop()},
    {id: "trans_up",    name: "Window more solid (under mouse)", def: "^!WheelUp", fn: (*) => TransStep(+1)},
    {id: "trans_down",  name: "Window more see-through (under mouse)", def: "^!WheelDown", fn: (*) => TransStep(-1)},
    {id: "trans_reset", name: "Reset window see-through",    def: "^!r",           fn: (*) => TransReset()},
    {id: "afk",         name: "Anti-AFK on / off",           def: "^!a",           fn: (*) => ToggleAfk()},
    {id: "lock",        name: "Lock app (ghost / click-through)", def: "^!l",      fn: (*) => GhostToggle()},
    {id: "unlock",      name: "Reset lock (unlock all apps)", def: "^!u",          fn: (*) => GhostResetAll()},
    {id: "wheel",       name: "Steering wheel on / off",       def: "SC00D",         fn: (*) => WheelToggle()},
    {id: "wheel_mode",  name: "Wheel mode (circle / slide)",   def: "SC01B",         fn: (*) => WheelSetMode(WhMode = "radial" ? "slide" : "radial")},
    {id: "wheel_up",    name: "Wheel lock +10 degrees",        def: "^PgUp",         fn: (*) => WheelSetLock(WhMax + 10)},
    {id: "wheel_down",  name: "Wheel lock -10 degrees",        def: "^PgDn",         fn: (*) => WheelSetLock(WhMax - 10)},
    {id: "wheel_reset", name: "Wheel lock back to 270",        def: "^Home",         fn: (*) => WheelSetLock(270)},
    {id: "sort",        name: "Sort downloads now",          def: "",              fn: (*) => SortNow(true)},
    {id: "bin_empty",   name: "Empty recycle bin",           def: "",              fn: (*) => BinEmpty()},
    {id: "spot_play",   name: "Spotify: play / pause",       def: "^!Space",       fn: (*) => SpotPlayPause()},
    {id: "spot_next",   name: "Spotify: next song",          def: "^!Right",       fn: (*) => SpotNext()},
    {id: "spot_prev",   name: "Spotify: previous song",      def: "^!Left",        fn: (*) => SpotPrev()},
    {id: "spot_like",   name: "Spotify: like / unlike song", def: "^!b",           fn: (*) => SpotLike()},
    {id: "spot_link",   name: "Spotify: copy link (album of the song)", def: "^!k", fn: (*) => SpotCopyLink()},
    {id: "spot_mark",   name: "Spotify: bookmark this moment", def: "^!m",     fn: (*) => SpotMark()},
    {id: "spot_mute",   name: "Spotify: mute / unmute (Windows volume)", def: "^!n", fn: (*) => SpotMuteToggle()},
    {id: "timer",       name: "Timer / alarm (type a time, then a name)", def: "^!i", fn: (*) => TimerOpen()},
    {id: "score_c",     name: "Score: +1 cuurn",              def: "^!Up",          fn: (*) => ScoreKey("c", 1)},
    {id: "score_o",     name: "Score: +1 opponent",           def: "^!Down",        fn: (*) => ScoreKey("o", 1)},
    {id: "score_c_dn",  name: "Score: -1 cuurn",              def: "^!+Up",         fn: (*) => ScoreKey("c", -1)},
    {id: "score_o_dn",  name: "Score: -1 opponent",           def: "^!+Down",       fn: (*) => ScoreKey("o", -1)},
    {id: "score_reset", name: "Score: reset to 0-0",          def: "^!+r",          fn: (*) => ScoreKey("", 0)},
    {id: "lyr_toggle",  name: "Overlay lyrics on / off",       def: "^!+y",         fn: (*) => LyrSetOn(!LyrOn)},
    {id: "drag_move",   name: "Move window (hold + drag)",   def: "^!LButton",     fn: (*) => DragMoveWin()}
]

global Master := true, SnippetsOn := true, ColorFmt := "HEX", ThemeName := "NEON", UiSize := "Auto"
global BootOn := true, BootSound := true, StartHub := true, AlwaysAdmin := false
global CapSave := true, CapFolder := "", CapEdit := true, ClickSounds := true, SnipHide := true
global OvOn := false, OvCorner := "TR", OvOpacity := 60, OvX := "", OvY := ""
global SortOn := false, SortFolder := "", SortDesktop := false, JunkOn := true, DeepFolder := ""
global OnTopBorder := true
global AfkTarget := "", AfkInterval := 120, AfkAction := "Jump (Space)", AfkIdleOnly := true, AfkFocus := false
global SessOn := true, SessFullOnly := false
global GhostTarget := "", GhostOpacity := 74, GhostNoFrame := true, GhostTop := true, GhostCenter := false
global ColorHist := [], Snips := [], SortLog := []

LoadSettings() {
    global
    for a in Actions {
        a.key := IniRead(INI, "Keys", a.id, a.def)
        a.on  := IniRead(INI, "KeyOn", a.id, "1") = "1"
        a.reg := ""
    }
    Master      := IniRead(INI, "General", "Master", "1") = "1"
    SnippetsOn  := IniRead(INI, "General", "Snippets", "1") = "1"
    ColorFmt    := IniRead(INI, "General", "ColorFormat", "HEX")
    ThemeName   := IniRead(INI, "General", "Theme", "NEON")
    UiSize      := IniRead(INI, "General", "HubSize", "Auto")
    if UiSize != "Auto"
        UiSize := IsInteger(UiSize) ? Integer(UiSize) : "Auto"
    BootOn      := IniRead(INI, "General", "BootScreen", "1") = "1"
    BootSound   := IniRead(INI, "General", "BootSound", "1") = "1"
    StartHub    := IniRead(INI, "General", "OpenHubOnStart", "1") = "1"
    AlwaysAdmin := IniRead(INI, "General", "AlwaysAdmin", "0") = "1"
    CapSave     := true            ; every screenshot is saved, so it shows up in the Gallery
    CapEdit     := IniRead(INI, "Capture", "DrawFirst", "1") = "1"
    ClickSounds := IniRead(INI, "General", "ClickSounds", "1") = "1"
    SnipHide    := IniRead(INI, "General", "HideSnippetText", "1") = "1"
    CapFolder   := IniRead(INI, "Capture", "Folder", EnvGet("USERPROFILE") "\Pictures\Nexus")
    OvOn        := IniRead(INI, "Overlay", "On", "0") = "1"
    OvCorner    := IniRead(INI, "Overlay", "Corner", "TR")
    OvOpacity   := Integer(IniRead(INI, "Overlay", "Opacity", "60"))
    OvX         := IniRead(INI, "Overlay", "X", "")
    OvY         := IniRead(INI, "Overlay", "Y", "")
    SortOn      := IniRead(INI, "Sorter", "On", "0") = "1"
    SortFolder  := IniRead(INI, "Sorter", "Folder", EnvGet("USERPROFILE") "\Downloads")
    SortDesktop := IniRead(INI, "Sorter", "Desktop", "0") = "1"
    JunkOn      := IniRead(INI, "Sorter", "FindJunk", "1") = "1"
    DeepFolder  := IniRead(INI, "Sorter", "DeepScanFolder", SortFolder)
    OnTopBorder := IniRead(INI, "Windows", "OnTopBorder", "1") = "1"
    AfkTarget   := IniRead(INI, "AntiAFK", "Target", "")
    AfkInterval := Integer(IniRead(INI, "AntiAFK", "Interval", "120"))
    AfkAction   := IniRead(INI, "AntiAFK", "Action", "Jump (Space)")
    AfkIdleOnly := IniRead(INI, "AntiAFK", "IdleOnly", "1") = "1"
    AfkFocus    := IniRead(INI, "AntiAFK", "FocusGame", "0") = "1"
    SessOn      := IniRead(INI, "Sessions", "On", "1") = "1"
    SessFullOnly := IniRead(INI, "Sessions", "FullscreenOnly", "0") = "1"
    GhostTarget  := IniRead(INI, "Ghost", "Target", "")
    GhostOpacity := Integer(IniRead(INI, "Ghost", "Opacity", "74"))
    GhostNoFrame := IniRead(INI, "Ghost", "HideFrame", "1") = "1"
    GhostTop     := IniRead(INI, "Ghost", "OnTop", "1") = "1"
    GhostCenter  := IniRead(INI, "Ghost", "Center", "0") = "1"
    HideRec     := IniRead(INI, "General", "HideFromRecording", "1") = "1"
    WhMax       := Integer(IniRead(INI, "Wheel", "MaxAngle", IniRead(A_ScriptDir "\beamng_mouse_wheel.ini", "Wheel", "MaxAngle", "270")))
    WhMode      := IniRead(INI, "Wheel", "Mode", "radial")
    WhSpring    := IniRead(INI, "Wheel", "Spring", "1") = "1"
    WhSize      := Integer(IniRead(INI, "Wheel", "Size", "360"))
    WhX         := IniRead(INI, "Wheel", "X", "")
    WhY         := IniRead(INI, "Wheel", "Y", "")
    if AfkInterval < 10
        AfkInterval := 10
    list := IniRead(INI, "Colors", "History", "")
    ColorHist := []
    for c in StrSplit(list, ",")
        if RegExMatch(c, "^[0-9A-Fa-f]{6}$")
            ColorHist.Push(StrUpper(c))
}

SaveSettings() {
    for a in Actions {
        IniWrite(a.key, INI, "Keys", a.id)
        IniWrite(a.on ? 1 : 0, INI, "KeyOn", a.id)
    }
    IniWrite(Master ? 1 : 0, INI, "General", "Master")
    IniWrite(SnippetsOn ? 1 : 0, INI, "General", "Snippets")
    IniWrite(ColorFmt, INI, "General", "ColorFormat")
    IniWrite(ThemeName, INI, "General", "Theme")
    IniWrite(UiSize, INI, "General", "HubSize")
    IniWrite(BootOn ? 1 : 0, INI, "General", "BootScreen")
    IniWrite(BootSound ? 1 : 0, INI, "General", "BootSound")
    IniWrite(StartHub ? 1 : 0, INI, "General", "OpenHubOnStart")
    IniWrite(AlwaysAdmin ? 1 : 0, INI, "General", "AlwaysAdmin")
    IniWrite(CapSave ? 1 : 0, INI, "Capture", "SaveFiles")
    IniWrite(CapEdit ? 1 : 0, INI, "Capture", "DrawFirst")
    IniWrite(ClickSounds ? 1 : 0, INI, "General", "ClickSounds")
    IniWrite(SnipHide ? 1 : 0, INI, "General", "HideSnippetText")
    IniWrite(CapFolder, INI, "Capture", "Folder")
    IniWrite(OvOn ? 1 : 0, INI, "Overlay", "On")
    IniWrite(OvCorner, INI, "Overlay", "Corner")
    IniWrite(OvOpacity, INI, "Overlay", "Opacity")
    IniWrite(OvX, INI, "Overlay", "X")
    IniWrite(OvY, INI, "Overlay", "Y")
    IniWrite(SortOn ? 1 : 0, INI, "Sorter", "On")
    IniWrite(SortFolder, INI, "Sorter", "Folder")
    IniWrite(SortDesktop ? 1 : 0, INI, "Sorter", "Desktop")
    IniWrite(JunkOn ? 1 : 0, INI, "Sorter", "FindJunk")
    IniWrite(DeepFolder, INI, "Sorter", "DeepScanFolder")
    IniWrite(OnTopBorder ? 1 : 0, INI, "Windows", "OnTopBorder")
    IniWrite(AfkTarget, INI, "AntiAFK", "Target")
    IniWrite(AfkInterval, INI, "AntiAFK", "Interval")
    IniWrite(AfkAction, INI, "AntiAFK", "Action")
    IniWrite(AfkIdleOnly ? 1 : 0, INI, "AntiAFK", "IdleOnly")
    IniWrite(AfkFocus ? 1 : 0, INI, "AntiAFK", "FocusGame")
    IniWrite(SessOn ? 1 : 0, INI, "Sessions", "On")
    IniWrite(SessFullOnly ? 1 : 0, INI, "Sessions", "FullscreenOnly")
    IniWrite(GhostTarget, INI, "Ghost", "Target")
    IniWrite(GhostOpacity, INI, "Ghost", "Opacity")
    IniWrite(GhostNoFrame ? 1 : 0, INI, "Ghost", "HideFrame")
    IniWrite(GhostTop ? 1 : 0, INI, "Ghost", "OnTop")
    IniWrite(GhostCenter ? 1 : 0, INI, "Ghost", "Center")
    IniWrite(HideRec ? 1 : 0, INI, "General", "HideFromRecording")
    IniWrite(WhMax, INI, "Wheel", "MaxAngle")
    IniWrite(WhMode, INI, "Wheel", "Mode")
    IniWrite(WhSpring ? 1 : 0, INI, "Wheel", "Spring")
    IniWrite(WhSize, INI, "Wheel", "Size")
    IniWrite(WhX, INI, "Wheel", "X")
    IniWrite(WhY, INI, "Wheel", "Y")
    hist := ""
    for c in ColorHist
        hist .= (hist = "" ? "" : ",") c
    IniWrite(hist, INI, "Colors", "History")
}

ActionById(id) {
    for a in Actions
        if a.id = id
            return a
}

; ==== HOTKEYS ================================================================

ApplyHotkey(a) {
    ctx := a.HasProp("ctx") ? a.ctx : ""     ; app-only keys (e.g. Minecraft) live under their own HotIf
    if a.reg != "" {
        if ctx
            HotIf(ctx)
        try Hotkey(a.reg, "Off")
        HotIf()
        a.reg := ""
    }
    if !a.on || a.key = ""
        return
    ; $ = keyboard hook, so it wins over Windows' own keys (not needed for mouse/wheel keys)
    name := RegExMatch(a.key, "i)Wheel|Button") ? a.key : "$" a.key
    try {
        if ctx
            HotIf(ctx)
        ; the master switch is exempt from suspend, so it can always turn things back on
        Hotkey(name, a.fn, a.id = "master" ? "On S" : "On")
        HotIf()
        a.reg := name
    } catch {
        HotIf()
        Toast("BAD KEY", "Couldn't bind " PrettyKey(a.key) " to " a.name, Clr.off)
    }
}

ToggleMaster(*) {
    global Master
    Master := !Master
    Suspend(!Master)
    SaveSettings()
    if Master
        Toast("SYSTEMS ONLINE", "All keybinds and snippets are active", Clr.ok)
    else
        Toast("ALL KEYBINDS OFF", "Turn back on: " PrettyKey(ActionById("master").key) " or the hub", Clr.off)
    HubRefresh()
}

; Turns "^!c" into "Ctrl + Alt + C"
PrettyKey(k) {
    if k = ""
        return "—  none"
    out := "", i := 1
    while i <= StrLen(k) {
        c := SubStr(k, i, 1)
        if c = "^"
            out .= "Ctrl + "
        else if c = "!"
            out .= "Alt + "
        else if c = "+"
            out .= "Shift + "
        else if c = "#"
            out .= "Win + "
        else if !(c = "<" || c = ">" || c = "*" || c = "~" || c = "$")
            break
        i++
    }
    rest := SubStr(k, i)
    if StrUpper(rest) = "SC00D"
        rest := "´"
    else if StrUpper(rest) = "SC01B"
        rest := "¨"
    else if rest = "LButton" || rest = "RButton" || rest = "MButton"
        rest := (rest = "LButton" ? "Left" : rest = "RButton" ? "Right" : "Middle") " click"
    return out (StrLen(rest) = 1 ? StrUpper(rest) : rest)
}

; Waits for a key combo. Returns e.g. "^!c", "" on timeout, "ESC" if cancelled.
CaptureKey() {
    wasSusp := A_IsSuspended
    Suspend(true)                 ; so existing hotkeys don't fire while you pick
    ih := InputHook("L0 T10")
    ih.VisibleText := false
    ih.VisibleNonText := false
    ih.KeyOpt("{All}", "E")
    ih.KeyOpt("{LCtrl}{RCtrl}{LAlt}{RAlt}{LShift}{RShift}{LWin}{RWin}", "-E")
    ih.Start()
    ih.Wait()
    Suspend(wasSusp)
    if ih.EndReason != "EndKey"
        return ""
    key := ih.EndKey
    if key = "Escape"
        return "ESC"
    if StrLen(key) = 1 {          ; normalise "!" -> "1" etc. when Shift was held
        vk := GetKeyVK(key)
        if vk
            key := GetKeyName(Format("vk{:X}", vk))
        key := StrLower(key)
    }
    mods := ih.EndMods, out := ""
    for sym in ["^", "!", "+", "#"]
        if InStr(mods, sym)
            out .= sym
    return out key
}

NoOp(*) {
}

; ==== SNIPPETS ===============================================================

global SnipReg := []

LoadSnips() {
    Snips.Length := 0
    if !FileExist(SNIPFILE) {
        Snips.Push({trig: ";mail", text: "loofedvin@gmail.com", on: true})
        SaveSnips()
        return
    }
    for line in StrSplit(FileRead(SNIPFILE, "UTF-8"), "`n", "`r") {
        if line = "" || SubStr(line, 1, 1) = "#"
            continue
        p := StrSplit(line, "`t", , 3)
        if p.Length < 3 || p[2] = ""
            continue
        Snips.Push({on: p[1] = "1", trig: p[2], text: UnescText(p[3])})
    }
}

SaveSnips() {
    out := "# NEXUS snippets: on<TAB>trigger<TAB>text   (\n = new line)`n"
    for s in Snips
        out .= (s.on ? "1" : "0") "`t" s.trig "`t" EscText(s.text) "`n"
    try FileDelete(SNIPFILE)
    FileAppend(out, SNIPFILE, "UTF-8")
}

ApplySnips() {
    for trig in SnipReg
        try Hotstring(HS trig, , "Off")
    SnipReg.Length := 0
    if !SnippetsOn
        return
    for s in Snips {
        if !s.on || s.trig = ""
            continue
        try {
            Hotstring(HS s.trig, s.text, "On")
            SnipReg.Push(s.trig)
        }
    }
}

EscText(s) {
    s := StrReplace(s, "\", "\\")
    s := StrReplace(s, "`r`n", "\n")
    s := StrReplace(s, "`n", "\n")
    return StrReplace(s, "`t", "\t")
}

UnescText(s) {
    out := "", i := 1, n := StrLen(s)
    while i <= n {
        c := SubStr(s, i, 1)
        if c = "\" && i < n {
            d := SubStr(s, i + 1, 1)
            out .= d = "n" ? "`n" : d = "t" ? "`t" : d
            i += 2
            continue
        }
        out .= c
        i++
    }
    return out
}

; ==== SMALL HELPERS ==========================================================

FormatBytes(b) {
    if b >= 1073741824
        return Round(b / 1073741824, 2) " GB"
    if b >= 1048576
        return Round(b / 1048576, 1) " MB"
    if b >= 1024
        return Round(b / 1024) " KB"
    return b " B"
}

FormatDur(s) {
    s := Integer(s)
    if s >= 3600
        return (s // 3600) "h " Format("{:02}", Mod(s // 60, 60)) "m"
    if s >= 60
        return (s // 60) "m " Format("{:02}", Mod(s, 60)) "s"
    return s "s"
}

WinRect(hwnd, &x, &y, &w, &h) {
    rc := Buffer(16, 0)
    if DllCall("dwmapi\DwmGetWindowAttribute", "Ptr", hwnd, "UInt", 9, "Ptr", rc, "UInt", 16) = 0 {
        x := NumGet(rc, 0, "Int"), y := NumGet(rc, 4, "Int")
        w := NumGet(rc, 8, "Int") - x, h := NumGet(rc, 12, "Int") - y
    } else
        WinGetPos(&x, &y, &w, &h, hwnd)
}

IsFullscreen(hwnd) {
    try {
        WinGetPos(&x, &y, &w, &h, hwnd)
        loop MonitorGetCount() {
            MonitorGet(A_Index, &l, &t, &r, &b)
            if x <= l && y <= t && x + w >= r && y + h >= b
                return true
        }
    }
    return false
}


; ==== CAPTURE ================================================================

global Capturing := false

; Shows a dark veil, lets you drag a box. Returns [x, y, w, h] or 0 if cancelled.
SelectRegion(label := "DRAG TO CAPTURE") {
    global Capturing
    if Capturing
        return 0
    Capturing := true
    ToastHide()
    vx := SysGet(76), vy := SysGet(77), vw := SysGet(78), vh := SysGet(79)

    dim := Gui("+AlwaysOnTop -Caption +ToolWindow -DPIScale")
    dim.BackColor := "000000"
    dim.Show("NA x" vx " y" vy " w" vw " h" vh)
    WinSetTransparent(110, "ahk_id " dim.Hwnd)
    cross := DllCall("LoadCursor", "Ptr", 0, "Ptr", 32515, "Ptr")
    setCls := A_PtrSize = 8 ? "SetClassLongPtr" : "SetClassLong"
    oldCur := DllCall(setCls, "Ptr", dim.Hwnd, "Int", -12, "Ptr", cross, "Ptr")
    DllCall("SetCursor", "Ptr", cross)

    sel := Gui("+AlwaysOnTop -Caption +ToolWindow -DPIScale +Owner" dim.Hwnd)
    sel.BackColor := Clr.cyan
    selShown := false
    Hotkey("*Escape", NoOp, "On S")     ; swallow Esc so your game doesn't see it
    MouseGetPos(&mx, &my)

    rect := 0
    loop {
        if GetKeyState("Escape", "P")
            break
        if GetKeyState("RButton", "P") {          ; whole monitor under the mouse
            KeyWait("RButton")
            MouseGetPos(&qx, &qy)
            MonitorGet(MonitorGetPrimary(), &l, &tp, &r, &b)
            loop MonitorGetCount() {
                MonitorGet(A_Index, &ml, &mt, &mr, &mb)
                if qx >= ml && qx < mr && qy >= mt && qy < mb
                    l := ml, tp := mt, r := mr, b := mb
            }
            rect := [l, tp, r - l, b - tp]
            break
        }
        if GetKeyState("LButton", "P") {
            MouseGetPos(&x1, &y1)
            rx := x1, ry := y1, rw := 0, rh := 0
            loop {
                MouseGetPos(&x2, &y2)
                rx := Min(x1, x2), ry := Min(y1, y2), rw := Abs(x2 - x1), rh := Abs(y2 - y1)
                if rw > 1 && rh > 1 {
                    sel.Show("NA x" rx " y" ry " w" rw " h" rh)
                    if !selShown {
                        WinSetTransparent(55, "ahk_id " sel.Hwnd)
                        selShown := true
                    }
                }
                ToolTip(rw " × " rh, x2 + 18, y2 + 18)
                if GetKeyState("Escape", "P") {
                    rw := 0
                    break
                }
                if !GetKeyState("LButton", "P")
                    break
                Sleep(8)
            }
            if rw > 2 && rh > 2
                rect := [rx, ry, rw, rh]
            break
        }
        MouseGetPos(&nx, &ny)
        mx := nx, my := ny
        Sleep(10)
    }

    ToolTip()
    DllCall(setCls, "Ptr", dim.Hwnd, "Int", -12, "Ptr", oldCur, "Ptr")
    sel.Destroy()
    dim.Destroy()
    KeyWait("Escape")
    try Hotkey("*Escape", "Off")
    if rect
        Sleep(40)   ; let the veil vanish from the screen
    Capturing := false
    return rect
}

ShotRegion(*) {
    if CapEdit
        return SnipStart()
    if !(r := SelectRegion("DRAG TO CAPTURE"))
        return
    CaptureRect(r[1], r[2], r[3], r[4])
}

ShotFull(*) {
    ToastHide()
    MouseGetPos(&mx, &my)
    loop MonitorGetCount() {
        MonitorGet(A_Index, &l, &t, &r, &b)
        if mx >= l && mx < r && my >= t && my < b
            return CaptureRect(l, t, r - l, b - t)
    }
    MonitorGet(MonitorGetPrimary(), &l, &t, &r, &b)
    CaptureRect(l, t, r - l, b - t)
}

ShotWindow(*) {
    hwnd := WinExist("A")
    if !hwnd
        return
    ToastHide()
    WinRect(hwnd, &x, &y, &w, &h)
    CaptureRect(x, y, w, h)
}

; Copies screen pixels into a new bitmap. scale > 1 enlarges it (used for text reading).
GrabBitmap(x, y, w, h, scale := 1) {
    dw := Round(w * scale), dh := Round(h * scale)
    hdcS := DllCall("GetDC", "Ptr", 0, "Ptr")
    hdcM := DllCall("gdi32\CreateCompatibleDC", "Ptr", hdcS, "Ptr")
    hbm  := DllCall("gdi32\CreateCompatibleBitmap", "Ptr", hdcS, "Int", dw, "Int", dh, "Ptr")
    old  := DllCall("gdi32\SelectObject", "Ptr", hdcM, "Ptr", hbm, "Ptr")
    if scale = 1
        DllCall("gdi32\BitBlt", "Ptr", hdcM, "Int", 0, "Int", 0, "Int", w, "Int", h
            , "Ptr", hdcS, "Int", x, "Int", y, "UInt", 0x40CC0020)
    else {
        DllCall("gdi32\SetStretchBltMode", "Ptr", hdcM, "Int", 4)   ; HALFTONE = smooth
        DllCall("gdi32\StretchBlt", "Ptr", hdcM, "Int", 0, "Int", 0, "Int", dw, "Int", dh
            , "Ptr", hdcS, "Int", x, "Int", y, "Int", w, "Int", h, "UInt", 0x40CC0020)
    }
    DllCall("gdi32\SelectObject", "Ptr", hdcM, "Ptr", old)
    DllCall("gdi32\DeleteDC", "Ptr", hdcM)
    DllCall("ReleaseDC", "Ptr", 0, "Ptr", hdcS)
    return hbm
}

; Screen pixels -> clipboard (+ PNG file). No delay, no editor.
CaptureRect(x, y, w, h) {
    if w < 2 || h < 2
        return
    FinishShot(GrabBitmap(x, y, w, h), w, h)
}

; bitmap -> PNG (if saving is on) + clipboard, with a toast
FinishShot(hbm, w, h, forceSave := false) {
    global LastShot
    path := ""
    path := SaveShot(hbm)
    BitmapToClipboard(hbm)
    if path != "" {
        LastShot := path
        SplitPath(path, &fname)
        Toast("CAPTURED  " w " × " h, "Copied  +  saved  " fname, Clr.cyan)
    } else
        Toast("CAPTURED  " w " × " h, "Copied to clipboard", Clr.cyan)
}

; saves into the Gallery folder; returns the path ("" if it failed)
SaveShot(hbm, prefix := "Shot") {
    global LastShot
    try DirCreate(CapFolder)
    path := SavePng(hbm, CapFolder "\" prefix "_" FormatTime(, "yyyy-MM-dd_HH-mm-ss") "_" A_MSec ".png")
    if path != ""
        LastShot := path
    return path
}

; Clipboard takes ownership of the bitmap
BitmapToClipboard(hbm) {
    if DllCall("OpenClipboard", "Ptr", A_ScriptHwnd) {
        DllCall("EmptyClipboard")
        if !DllCall("SetClipboardData", "UInt", 2, "Ptr", hbm, "Ptr")
            DllCall("gdi32\DeleteObject", "Ptr", hbm)
        DllCall("CloseClipboard")
    } else
        DllCall("gdi32\DeleteObject", "Ptr", hbm)
}

GdipStart() {
    static token := 0
    if !token {
        DllCall("LoadLibrary", "Str", "gdiplus", "Ptr")
        si := Buffer(24, 0)
        NumPut("UInt", 1, si)
        DllCall("gdiplus\GdiplusStartup", "Ptr*", &token, "Ptr", si, "Ptr", 0)
    }
}

SavePng(hbm, path) {
    GdipStart()
    pBmp := 0
    DllCall("gdiplus\GdipCreateBitmapFromHBITMAP", "Ptr", hbm, "Ptr", 0, "Ptr*", &pBmp)
    clsid := Buffer(16)
    DllCall("ole32\CLSIDFromString", "WStr", "{557CF406-1A04-11D3-9A73-0000F81EF32E}", "Ptr", clsid)
    r := DllCall("gdiplus\GdipSaveImageToFile", "Ptr", pBmp, "WStr", path, "Ptr", clsid, "Ptr", 0)
    DllCall("gdiplus\GdipDisposeImage", "Ptr", pBmp)
    return r = 0 ? path : ""
}

; ==== SNIP EDITOR (PrtSc: freeze, dim, select, draw) ==========================
; The screen freezes and dims. Drag to select (it lights up), draw on it with the
; brush / marker / eraser / box / arrow, then Enter = copy, Esc = cancel.

global Snip := "", LastShot := ""
global SnipToolKeys := ["select", "pen", "marker", "eraser", "box", "arrow"]
global SnipColors := ["FF3B5C", "FFD400", "00F0FF", "00FF9C", "FFFFFF", "000000"]

SnipMakeDC(bmp, &oldObj) {
    hdcS := DllCall("GetDC", "Ptr", 0, "Ptr")
    dc := DllCall("gdi32\CreateCompatibleDC", "Ptr", hdcS, "Ptr")
    DllCall("ReleaseDC", "Ptr", 0, "Ptr", hdcS)
    oldObj := DllCall("gdi32\SelectObject", "Ptr", dc, "Ptr", bmp, "Ptr")
    return dc
}

SnipNewBmp(w, h) {
    hdcS := DllCall("GetDC", "Ptr", 0, "Ptr")
    b := DllCall("gdi32\CreateCompatibleBitmap", "Ptr", hdcS, "Int", w, "Int", h, "Ptr")
    DllCall("ReleaseDC", "Ptr", 0, "Ptr", hdcS)
    return b
}

Blt(dst, x, y, w, h, src, sx, sy) => DllCall("gdi32\BitBlt", "Ptr", dst, "Int", x, "Int", y, "Int", w, "Int", h, "Ptr", src, "Int", sx, "Int", sy, "UInt", 0xCC0020)

SnipStart(*) {
    global Snip
    if Snip || Capturing
        return
    ToastHide()
    vx := SysGet(76), vy := SysGet(77), vw := SysGet(78), vh := SysGet(79)
    base := GrabBitmap(vx, vy, vw, vh)
    baseDC := SnipMakeDC(base, &oBase)
    orig := SnipNewBmp(vw, vh), origDC := SnipMakeDC(orig, &oOrig)
    Blt(origDC, 0, 0, vw, vh, baseDC, 0, 0)
    dim := SnipNewBmp(vw, vh), dimDC := SnipMakeDC(dim, &oDim)
    Blt(dimDC, 0, 0, vw, vh, baseDC, 0, 0)
    blk := SnipNewBmp(1, 1), blkDC := SnipMakeDC(blk, &oBlk)
    DllCall("gdi32\PatBlt", "Ptr", blkDC, "Int", 0, "Int", 0, "Int", 1, "Int", 1, "UInt", 0x42)   ; black
    DllCall("msimg32\AlphaBlend", "Ptr", dimDC, "Int", 0, "Int", 0, "Int", vw, "Int", vh
        , "Ptr", blkDC, "Int", 0, "Int", 0, "Int", 1, "Int", 1, "UInt", 150 << 16)             ; darken
    DllCall("gdi32\SelectObject", "Ptr", blkDC, "Ptr", oBlk)
    DllCall("gdi32\DeleteDC", "Ptr", blkDC)
    DllCall("gdi32\DeleteObject", "Ptr", blk)
    back := SnipNewBmp(vw, vh), backDC := SnipMakeDC(back, &oBack)
    font := DllCall("gdi32\CreateFontW", "Int", -15, "Int", 0, "Int", 0, "Int", 0, "Int", 700, "UInt", 0, "UInt", 0, "UInt", 0
        , "UInt", 0, "UInt", 0, "UInt", 0, "UInt", 5, "UInt", 0, "Str", "Consolas", "Ptr")

    g := Gui("+AlwaysOnTop -Caption +ToolWindow -DPIScale")
    g.BackColor := "000000"
    Snip := {gui: g, hwnd: g.Hwnd, vx: vx, vy: vy, vw: vw, vh: vh
        , bmpBase: base, baseDC: baseDC, oBase: oBase, orig: orig, origDC: origDC, oOrig: oOrig
        , dim: dim, dimDC: dimDC, oDim: oDim, back: back, backDC: backDC, oBack: oBack, font: font
        , sel: 0, tool: "select", color: SnipColors[1], size: 4, undo: [], bar: "", btn: Map()}
    SnipRender(false)
    g.Show("x" vx " y" vy " w" vw " h" vh)
    SnipRender()
    SnipBuildBar()
    for k, f in Map("*Escape", SnipCancel, "*Enter", SnipCopy, "*NumpadEnter", SnipCopy, "^z", SnipUndo, "^c", SnipCopy, "^s", SnipToFile)
        Hotkey(k, f, "On S")
    for i, t in SnipToolKeys                    ; 1-6 pick a tool
        Hotkey(String(i), SnipSetTool.Bind(t), "On S")
}

; draws dimmed screen + bright selection + border, then shows it
SnipRender(toScreen := true) {
    s := Snip
    if !s
        return
    Blt(s.backDC, 0, 0, s.vw, s.vh, s.dimDC, 0, 0)
    oFont := DllCall("gdi32\SelectObject", "Ptr", s.backDC, "Ptr", s.font, "Ptr")
    DllCall("gdi32\SetBkMode", "Ptr", s.backDC, "Int", 1)
    if s.sel {
        x := s.sel[1], y := s.sel[2], w := s.sel[3], h := s.sel[4]
        Blt(s.backDC, x, y, w, h, s.baseDC, x, y)
        SnipDecor(s.backDC, x, y, w, h)
    }
    DllCall("gdi32\SelectObject", "Ptr", s.backDC, "Ptr", oFont)
    if toScreen {
        hdc := DllCall("GetDC", "Ptr", s.hwnd, "Ptr")
        Blt(hdc, 0, 0, s.vw, s.vh, s.backDC, 0, 0)
        DllCall("ReleaseDC", "Ptr", s.hwnd, "Ptr", hdc)
    }
}

SnipOnPaint(wParam, lParam, msg, hwnd) {
    if !Snip || hwnd != Snip.hwnd
        return
    ps := Buffer(A_PtrSize = 8 ? 72 : 64, 0)
    hdc := DllCall("BeginPaint", "Ptr", hwnd, "Ptr", ps, "Ptr")
    Blt(hdc, 0, 0, Snip.vw, Snip.vh, Snip.backDC, 0, 0)
    DllCall("EndPaint", "Ptr", hwnd, "Ptr", ps)
    return 0
}

SnipOnErase(wParam, lParam, msg, hwnd) {
    if Snip && hwnd = Snip.hwnd
        return 1
}

SnipOnCursor(wParam, lParam, msg, hwnd) {
    static cross := DllCall("LoadCursor", "Ptr", 0, "Ptr", 32515, "Ptr")
    if Snip && hwnd = Snip.hwnd {
        DllCall("SetCursor", "Ptr", cross)
        return 1
    }
}

SnipMonitorAt(sx, sy) {
    MonitorGet(MonitorGetPrimary(), &l, &tp, &r, &b)
    loop MonitorGetCount() {
        MonitorGet(A_Index, &ml, &mt, &mr, &mb)
        if sx >= ml && sx < mr && sy >= mt && sy < mb
            l := ml, tp := mt, r := mr, b := mb
    }
    return [l - Snip.vx, tp - Snip.vy, r - l, b - tp]
}

SnipOnRDown(wParam, lParam, msg, hwnd) {
    if !Snip || hwnd != Snip.hwnd
        return
    MouseGetPos(&mx, &my)
    Snip.sel := SnipMonitorAt(mx, my)
    if Snip.tool = "select" {
        SetTimer(SnipCopy, -1)              ; whole screen, copied right away
        return 0
    }
    SnipRender()
    SnipPlaceBar()
    return 0
}

SnipOnDown(wParam, lParam, msg, hwnd) {
    if !Snip || hwnd != Snip.hwnd
        return
    SetTimer(SnipDrag, -1)          ; run the drag in its own thread
    return 0
}

SnipInSel(x, y) {
    s := Snip.sel
    return s && x >= s[1] && y >= s[2] && x < s[1] + s[3] && y < s[2] + s[4]
}

SnipDrag() {
    s := Snip
    if !s
        return
    MouseGetPos(&mx, &my)
    x0 := mx - s.vx, y0 := my - s.vy
    if s.tool = "select" || !SnipInSel(x0, y0) {
        ; ---- make a new selection
        loop {
            MouseGetPos(&mx, &my)
            cx := mx - s.vx, cy := my - s.vy
            s.sel := [Min(x0, cx), Min(y0, cy), Abs(cx - x0), Abs(cy - y0)]
            SnipRender()
            if !GetKeyState("LButton", "P")
                break
            Sleep(10)
        }
        if s.sel[3] < 3 || s.sel[4] < 3
            s.sel := 0
        if s.sel && s.tool = "select"
            return SnipCopy()               ; SELECT tool: copy right away, no extra click
        SnipRender()
        SnipPlaceBar()
        return
    }
    ; ---- draw inside the selection
    sx := s.sel[1], sy := s.sel[2], sw := s.sel[3], sh := s.sel[4]
    snap := SnipSnapshot()
    dc := s.baseDC, tool := s.tool
    DllCall("gdi32\IntersectClipRect", "Ptr", dc, "Int", sx, "Int", sy, "Int", sx + sw, "Int", sy + sh)
    size := tool = "marker" ? s.size * 4 + 6 : tool = "eraser" ? s.size * 5 + 10 : s.size
    pen := DllCall("gdi32\CreatePen", "Int", 0, "Int", size, "UInt", BGR(s.color), "Ptr")
    oPen := DllCall("gdi32\SelectObject", "Ptr", dc, "Ptr", pen, "Ptr")
    oBr := DllCall("gdi32\SelectObject", "Ptr", dc, "Ptr", DllCall("gdi32\GetStockObject", "Int", 5, "Ptr"), "Ptr")
    DllCall("gdi32\SetROP2", "Ptr", dc, "Int", tool = "marker" ? 9 : 13)    ; marker = highlighter blend
    snapDC := SnipMakeDC(snap.bmp, &oSnap)
    lx := x0, ly := y0
    if tool = "pen" || tool = "marker" {
        DllCall("gdi32\MoveToEx", "Ptr", dc, "Int", x0, "Int", y0, "Ptr", 0)
        DllCall("gdi32\LineTo", "Ptr", dc, "Int", x0 + 1, "Int", y0)
    } else if tool = "eraser"
        SnipErase(x0, y0, x0, y0, size)
    SnipRender()
    loop {
        MouseGetPos(&mx, &my)
        cx := mx - s.vx, cy := my - s.vy
        if cx != lx || cy != ly {
            switch tool {
                case "pen", "marker":
                    DllCall("gdi32\MoveToEx", "Ptr", dc, "Int", lx, "Int", ly, "Ptr", 0)
                    DllCall("gdi32\LineTo", "Ptr", dc, "Int", cx, "Int", cy)
                case "eraser":
                    SnipErase(lx, ly, cx, cy, size)
                default:
                    Blt(dc, sx, sy, sw, sh, snapDC, 0, 0)          ; undo the preview, redraw the shape
                    if tool = "box"
                        DllCall("gdi32\Rectangle", "Ptr", dc, "Int", x0, "Int", y0, "Int", cx, "Int", cy)
                    else
                        SnipArrow(dc, x0, y0, cx, cy, size)
            }
            SnipRender()
            lx := cx, ly := cy
        }
        if !GetKeyState("LButton", "P")
            break
        Sleep(8)
    }
    DllCall("gdi32\SelectObject", "Ptr", snapDC, "Ptr", oSnap)
    DllCall("gdi32\DeleteDC", "Ptr", snapDC)
    DllCall("gdi32\SetROP2", "Ptr", dc, "Int", 13)
    DllCall("gdi32\SelectObject", "Ptr", dc, "Ptr", oBr)
    DllCall("gdi32\SelectObject", "Ptr", dc, "Ptr", oPen)
    DllCall("gdi32\DeleteObject", "Ptr", pen)
    DllCall("gdi32\SelectClipRgn", "Ptr", dc, "Ptr", 0)
}

; eraser: copies the original (frozen) pixels back along the stroke
SnipErase(x1, y1, x2, y2, size) {
    steps := Max(1, Ceil(Max(Abs(x2 - x1), Abs(y2 - y1)) / Max(1, size // 3)))
    loop steps + 1 {
        t := (A_Index - 1) / steps
        px := Round(x1 + (x2 - x1) * t) - size // 2, py := Round(y1 + (y2 - y1) * t) - size // 2
        Blt(Snip.baseDC, px, py, size, size, Snip.origDC, px, py)
    }
}

SnipArrow(dc, x0, y0, x1, y1, size) {
    DllCall("gdi32\MoveToEx", "Ptr", dc, "Int", x0, "Int", y0, "Ptr", 0)
    DllCall("gdi32\LineTo", "Ptr", dc, "Int", x1, "Int", y1)
    a := DllCall("msvcrt\atan2", "Double", y1 - y0, "Double", x1 - x0, "Cdecl Double")
    L := 12 + size * 3
    for d in [0.45, -0.45] {
        DllCall("gdi32\MoveToEx", "Ptr", dc, "Int", x1, "Int", y1, "Ptr", 0)
        DllCall("gdi32\LineTo", "Ptr", dc, "Int", Round(x1 - L * Cos(a + d)), "Int", Round(y1 - L * Sin(a + d)))
    }
}

; copy of the selected area before a stroke (for undo)
SnipSnapshot() {
    s := Snip
    sx := s.sel[1], sy := s.sel[2], sw := s.sel[3], sh := s.sel[4]
    bmp := SnipNewBmp(sw, sh)
    dc := SnipMakeDC(bmp, &o)
    Blt(dc, 0, 0, sw, sh, s.baseDC, sx, sy)
    DllCall("gdi32\SelectObject", "Ptr", dc, "Ptr", o)
    DllCall("gdi32\DeleteDC", "Ptr", dc)
    snap := {bmp: bmp, x: sx, y: sy, w: sw, h: sh}
    s.undo.Push(snap)
    while s.undo.Length > 20
        DllCall("gdi32\DeleteObject", "Ptr", s.undo.RemoveAt(1).bmp)
    return snap
}

SnipUndo(*) {
    if !Snip || !Snip.undo.Length
        return
    snap := Snip.undo.Pop()
    dc := SnipMakeDC(snap.bmp, &o)
    Blt(Snip.baseDC, snap.x, snap.y, snap.w, snap.h, dc, 0, 0)
    DllCall("gdi32\SelectObject", "Ptr", dc, "Ptr", o)
    DllCall("gdi32\DeleteDC", "Ptr", dc)
    DllCall("gdi32\DeleteObject", "Ptr", snap.bmp)
    SnipRender()
}

SnipBuildBar() {
    global SnipBarHover
    s := Snip
    SnipBarHover := 0
    b := Gui("+AlwaysOnTop -Caption +ToolWindow -DPIScale +E0x80000 +Owner" s.hwnd)
    L := SnipBarItems(), M := Round(12 * GxScale)
    b.Show("NA x-4000 y-4000 w" (L.w + M * 2) " h" (L.h + M * 2))
    s.bar := b
    SnipBarDraw()
    SnipPlaceBar()
}

; under the selection (or above / inside it), or top-center when nothing is selected
SnipPlaceBar() {
    s := Snip
    if !s || !s.bar
        return
    WinGetPos(, , &bw, &bh, "ahk_id " s.bar.Hwnd)
    if s.sel {
        x := s.vx + s.sel[1] + (s.sel[3] - bw) // 2
        y := s.vy + s.sel[2] + s.sel[4] + 10
        if y + bh > s.vy + s.vh
            y := s.vy + s.sel[2] - bh - 10
        if y < s.vy
            y := s.vy + s.sel[2] + 10
    } else {
        MouseGetPos(&mx, &my)
        m := SnipMonitorAt(mx, my)
        x := s.vx + m[1] + (m[3] - bw) // 2
        y := s.vy + m[2] + 16
    }
    x := Max(s.vx, Min(x, s.vx + s.vw - bw))
    WinMove(x, y, , , "ahk_id " s.bar.Hwnd)
}

SnipBarRefresh() => SnipBarDraw()

SnipSetTool(t, *) {
    Snip.tool := t
    if t = "marker" && Snip.color = SnipColors[1]
        Snip.color := SnipColors[2]             ; markers start yellow
    SnipBarRefresh()
}
SnipSetColor(c, *) {
    Snip.color := c
    if Snip.tool = "select" || Snip.tool = "eraser"
        Snip.tool := "pen"                      ; picking a color = start drawing
    SnipBarRefresh()
}
SnipSetSize(z, *) {
    Snip.size := z
    SnipBarRefresh()
}

; Ends the editor. keep=true returns {hbm, x, y, w, h} of the selection.
SnipEnd(keep) {
    ToolTip()
    global Snip
    s := Snip
    if !s
        return 0
    out := 0
    if keep {
        if !s.sel {
            MouseGetPos(&mx, &my)
            s.sel := SnipMonitorAt(mx, my)
        }
        sx := s.sel[1], sy := s.sel[2], sw := s.sel[3], sh := s.sel[4]
        hbm := SnipNewBmp(sw, sh)
        dc := SnipMakeDC(hbm, &o)
        Blt(dc, 0, 0, sw, sh, s.baseDC, sx, sy)
        DllCall("gdi32\SelectObject", "Ptr", dc, "Ptr", o)
        DllCall("gdi32\DeleteDC", "Ptr", dc)
        out := {hbm: hbm, x: s.vx + sx, y: s.vy + sy, w: sw, h: sh}
    }
    Snip := ""
    for k in ["*Escape", "*Enter", "*NumpadEnter", "^z", "^c", "^s", "1", "2", "3", "4", "5", "6"]
        try Hotkey(k, "Off")
    try s.bar.Destroy()
    try s.gui.Destroy()
    for pair in [[s.baseDC, s.oBase, s.bmpBase], [s.origDC, s.oOrig, s.orig], [s.dimDC, s.oDim, s.dim], [s.backDC, s.oBack, s.back]] {
        DllCall("gdi32\SelectObject", "Ptr", pair[1], "Ptr", pair[2])
        DllCall("gdi32\DeleteDC", "Ptr", pair[1])
        DllCall("gdi32\DeleteObject", "Ptr", pair[3])
    }
    for u in s.undo
        DllCall("gdi32\DeleteObject", "Ptr", u.bmp)
    DllCall("gdi32\DeleteObject", "Ptr", s.font)
    return out
}

SnipCopy(*) {
    if r := SnipEnd(true)
        FinishShot(r.hbm, r.w, r.h)
}
SnipToFile(*) {
    if r := SnipEnd(true)
        FinishShot(r.hbm, r.w, r.h, true)
}
SnipPin(*) {
    if r := SnipEnd(true) {
        SaveShot(r.hbm)
        PinRect(r.x, r.y, r.w, r.h, r.hbm)
    }
}
SnipCancel(*) {
    KeyWait("Escape")
    SnipEnd(false)
}

; ==== OCR (copy text from screen) ============================================
; Uses Windows' built-in text recognition through nexus_ocr.ps1.

OcrRegion(*) {
    if !(r := SelectRegion("DRAG OVER TEXT TO READ IT"))
        return
    if !FileExist(OCRPS1)
        return Toast("TEXT READER MISSING", "nexus_ocr.ps1 must be next to the script", Clr.off)
    w := r[3], h := r[4]
    ; small text reads much better when it's enlarged smoothly: aim for big letters
    scale := h < 40 ? 6 : h < 90 ? 5 : h < 200 ? 4 : h < 500 ? 3 : h < 1000 ? 2 : 1
    scale := Max(1, Min(scale, Floor(9000 / (Max(w, h) + 40))))   ; Windows' reader caps image size
    hbm := GrabBitmap(r[1], r[2], w, h)
    img1 := A_Temp "\nexus_ocr1.png", img2 := A_Temp "\nexus_ocr2.png", out := A_Temp "\nexus_ocr.txt"
    try FileDelete(out)
    ; two versions: dark-on-light and inverted (light text on dark UIs reads better flipped)
    OcrPrep(hbm, w, h, scale, false, img1)
    OcrPrep(hbm, w, h, scale, true, img2)
    DllCall("gdi32\DeleteObject", "Ptr", hbm)
    Toast("READING TEXT...", "One moment", Clr.pink)
    try RunWait('powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' OCRPS1 '" "' img1 '|' img2 '" "' out '"', , "Hide")
    text := ""
    try text := Trim(FileRead(out, "UTF-8"), " `t`r`n")
    if text = ""
        return Toast("NO TEXT FOUND", "Try a bigger area or clearer text", Clr.warn)
    A_Clipboard := text
    preview := SubStr(StrReplace(StrReplace(text, "`r", ""), "`n", " "), 1, 46)
    Toast("TEXT COPIED  ·  " StrLen(text) " CHARS", preview, Clr.ok)
}

; enlarge with smooth (bicubic) scaling, make it grey with more contrast, optionally invert,
; and add a margin around it, then save as PNG for the text reader
OcrPrep(hbm, w, h, scale, invert, path) {
    GdipStart()
    src := 0, dst := 0, g := 0, ia := 0
    DllCall("gdiplus\GdipCreateBitmapFromHBITMAP", "Ptr", hbm, "Ptr", 0, "Ptr*", &src)
    pad := 24, W2 := w * scale + pad * 2, H2 := h * scale + pad * 2
    DllCall("gdiplus\GdipCreateBitmapFromScan0", "Int", W2, "Int", H2, "Int", 0, "Int", 0x26200A, "Ptr", 0, "Ptr*", &dst)
    DllCall("gdiplus\GdipGetImageGraphicsContext", "Ptr", dst, "Ptr*", &g)
    ; contrast c around the middle; invert flips it
    c := 1.6, t := 0.5 * (1 - c)
    k := invert ? -c : c, o := invert ? 1 - t : t
    ; margin colour = the corner pixel run through the same change, so the edge doesn't look like text
    argb := 0
    DllCall("gdiplus\GdipBitmapGetPixel", "Ptr", src, "Int", 0, "Int", 0, "UInt*", &argb)
    lum := (0.299 * ((argb >> 16) & 255) + 0.587 * ((argb >> 8) & 255) + 0.114 * (argb & 255)) / 255
    v := Round(Max(0, Min(1, k * lum + o)) * 255)
    DllCall("gdiplus\GdipGraphicsClear", "Ptr", g, "UInt", 0xFF000000 | (v << 16) | (v << 8) | v)
    DllCall("gdiplus\GdipSetInterpolationMode", "Ptr", g, "Int", 7)        ; high quality bicubic
    DllCall("gdiplus\GdipSetPixelOffsetMode", "Ptr", g, "Int", 4)
    cm := Buffer(100, 0)                                                    ; 5x5 colour matrix
    for i, wt in [0.299, 0.587, 0.114]
        loop 3
            NumPut("Float", wt * k, cm, ((i - 1) * 5 + A_Index - 1) * 4)
    NumPut("Float", 1, cm, (3 * 5 + 3) * 4)
    loop 3
        NumPut("Float", o, cm, (4 * 5 + A_Index - 1) * 4)
    NumPut("Float", 1, cm, (4 * 5 + 4) * 4)
    DllCall("gdiplus\GdipCreateImageAttributes", "Ptr*", &ia)
    DllCall("gdiplus\GdipSetImageAttributesColorMatrix", "Ptr", ia, "Int", 0, "Int", 1, "Ptr", cm, "Ptr", 0, "Int", 0)
    DllCall("gdiplus\GdipSetImageAttributesWrapMode", "Ptr", ia, "Int", 3, "UInt", 0, "Int", 0)   ; clamp: no dark edge
    DllCall("gdiplus\GdipDrawImageRectRectI", "Ptr", g, "Ptr", src, "Int", pad, "Int", pad, "Int", w * scale, "Int", h * scale
        , "Int", 0, "Int", 0, "Int", w, "Int", h, "Int", 2, "Ptr", ia, "Ptr", 0, "Ptr", 0)
    clsid := Buffer(16)
    DllCall("ole32\CLSIDFromString", "WStr", "{557CF406-1A04-11D3-9A73-0000F81EF32E}", "Ptr", clsid)
    DllCall("gdiplus\GdipSaveImageToFile", "Ptr", dst, "WStr", path, "Ptr", clsid, "Ptr", 0)
    DllCall("gdiplus\GdipDisposeImageAttributes", "Ptr", ia)
    DllCall("gdiplus\GdipDeleteGraphics", "Ptr", g)
    DllCall("gdiplus\GdipDisposeImage", "Ptr", dst)
    DllCall("gdiplus\GdipDisposeImage", "Ptr", src)
}

; ==== PIN (screenshot that floats on top) ====================================

global Pins := Map()

PinRegion(*) {
    if r := SelectRegion("DRAG AN AREA TO PIN")
        PinRect(r[1], r[2], r[3], r[4])
}

PinRect(x, y, w, h, hbm := 0) {
    if !hbm {
        hbm := GrabBitmap(x, y, w, h)
        SaveShot(hbm)
    }
    g := Gui("+AlwaysOnTop -Caption +ToolWindow -DPIScale")
    g.BackColor := Clr.cyan
    g.MarginX := 0, g.MarginY := 0
    g.Add("Picture", "x2 y2 w" w " h" h, "HBITMAP:" hbm)
    g.OnEvent("Escape", PinClose)
    g.OnEvent("ContextMenu", PinClose)
    g.Show("x" (x - 2) " y" (y - 2) " w" (w + 4) " h" (h + 4))
    Pins[g.Hwnd] := {gui: g, op: 255}
    Toast("PINNED", "Drag to move  ·  scroll = fade  ·  right-click closes", Clr.cyan)
    HubRefresh()
}

PinClose(g, *) {
    try Pins.Delete(g.Hwnd)
    try g.Destroy()
    HubRefresh()
}

CloseAllPins() {
    for hwnd, p in Pins.Clone()
        try p.gui.Destroy()
    Pins.Clear()
    HubRefresh()
}

OnPinWheel(wParam, lParam, msg, hwnd) {
    root := DllCall("GetAncestor", "Ptr", hwnd, "UInt", 2, "Ptr")
    if Snip && root = Snip.hwnd {               ; snip editor: wheel = brush size
        up := ((wParam >> 16) & 0xFFFF) < 0x8000
        sizes := [2, 4, 9], idx := 2
        for i, v in sizes
            if v = Snip.size
                idx := i
        SnipSetSize(sizes[Max(1, Min(3, idx + (up ? 1 : -1)))])
        return 0
    }
    if !Pins.Has(root)
        return
    delta := (wParam >> 16) & 0xFFFF
    if delta > 0x7FFF
        delta -= 0x10000
    p := Pins[root]
    p.op := Max(40, Min(255, p.op + (delta > 0 ? 20 : -20)))
    WinSetTransparent(p.op = 255 ? "Off" : p.op, "ahk_id " root)
    return 0
}

; ==== COLOR ==================================================================

global Picking := false, PickGui := "", PickCur := "000000", PickLast := ""
global PickSwatch := "", PickHex := "", PickRgb := ""

ColorPickStart(*) {
    global Picking, PickGui, PickSwatch, PickHex, PickRgb, PickLast
    if Picking
        return
    Picking := true, PickLast := ""
    g := Gui("+AlwaysOnTop -Caption +ToolWindow +E0x20 +E0x08000000")
    g.BackColor := Clr.bg
    g.MarginX := 0, g.MarginY := 0
    ; top 150x150 is the zoom lens (drawn directly, no control there)
    g.Add("Text", "x0 y150 w150 h2 Background" Clr.cyan)
    PickSwatch := g.Add("Text", "x8 y160 w28 h28 Background000000")
    g.SetFont("s11 bold c" Clr.text, "Consolas")
    PickHex := g.Add("Text", "x44 y158 w104 h18", "#000000")
    g.SetFont("s8 norm c" Clr.dim, "Consolas")
    PickRgb := g.Add("Text", "x44 y177 w104 h14", "0, 0, 0")
    g.Add("Text", "x8 y196 w140 h14", "CLICK copy  ·  ESC cancel")
    g.Show("NA x-4000 y-4000 w150 h214")
    PickGui := g
    Hotkey("*LButton", ColorPickDone, "On S")
    Hotkey("*Escape", ColorPickCancel, "On S")
    Hotkey("*RButton", ColorPickCancel, "On S")
    SetTimer(PickTick, 20)
}

PickTick() {
    global PickCur, PickLast
    static brush := 0
    if !brush
        brush := DllCall("gdi32\CreateSolidBrush", "UInt", BGR(Clr.cyan), "Ptr")
    if !PickGui
        return
    MouseGetPos(&x, &y)
    PickCur := SubStr(PixelGetColor(x, y), 3)
    if PickCur != PickLast {
        PickLast := PickCur
        PickHex.Text := "#" PickCur
        PickRgb.Text := HexToRgb(PickCur)
        PickSwatch.Opt("Background" PickCur)
        PickSwatch.Redraw()
    }
    WinGetPos(, , &gw, &gh, "ahk_id " PickGui.Hwnd)
    nx := x + 24, ny := y + 24
    if nx + gw > SysGet(76) + SysGet(78)
        nx := x - gw - 24
    if ny + gh > SysGet(77) + SysGet(79)
        ny := y - gh - 24
    WinMove(nx, ny, , , "ahk_id " PickGui.Hwnd)
    s := A_ScreenDPI / 96
    z := Round(150 * s), cx := Round(70 * s), cw := Round(10 * s)
    hdcS := DllCall("GetDC", "Ptr", 0, "Ptr")
    hdcG := DllCall("GetDC", "Ptr", PickGui.Hwnd, "Ptr")
    DllCall("gdi32\SetStretchBltMode", "Ptr", hdcG, "Int", 3)
    DllCall("gdi32\StretchBlt", "Ptr", hdcG, "Int", 0, "Int", 0, "Int", z, "Int", z
        , "Ptr", hdcS, "Int", x - 7, "Int", y - 7, "Int", 15, "Int", 15, "UInt", 0x00CC0020)
    rc := Buffer(16)
    NumPut("Int", cx - 1, "Int", cx - 1, "Int", cx + cw + 1, "Int", cx + cw + 1, rc)
    DllCall("FrameRect", "Ptr", hdcG, "Ptr", rc, "Ptr", brush)
    DllCall("ReleaseDC", "Ptr", PickGui.Hwnd, "Ptr", hdcG)
    DllCall("ReleaseDC", "Ptr", 0, "Ptr", hdcS)
}

ColorPickDone(*) {
    hex := PickCur
    KeyWait("LButton")
    ColorPickEnd()
    A_Clipboard := FormatColor(hex)
    AddColor(hex)
    Toast("COLOR COPIED", FormatColor(hex), hex)
}

ColorPickCancel(*) {
    KeyWait("Escape")
    KeyWait("RButton")
    ColorPickEnd()
}

ColorPickEnd() {
    global Picking, PickGui
    SetTimer(PickTick, 0)
    for k in ["*LButton", "*Escape", "*RButton"]
        try Hotkey(k, "Off")
    try PickGui.Destroy()
    PickGui := ""
    Picking := false
}

AddColor(hex) {
    loop ColorHist.Length {
        i := ColorHist.Length - A_Index + 1
        if ColorHist[i] = hex
            ColorHist.RemoveAt(i)
    }
    ColorHist.InsertAt(1, hex)
    while ColorHist.Length > 16
        ColorHist.Pop()
    SaveSettings()
    HubRefresh()
}

HexToRgb(h) {
    return Integer("0x" SubStr(h, 1, 2)) ", " Integer("0x" SubStr(h, 3, 2)) ", " Integer("0x" SubStr(h, 5, 2))
}

FormatColor(h) => ColorFmt = "HEX" ? "#" h : "rgb(" HexToRgb(h) ")"


; ==== OVERLAY ================================================================

global OvGui := "", OvCtl := Map(), OvStart := A_TickCount

ToggleOverlay(*) {
    global OvOn
    OvOn := !OvOn
    if OvOn
        OverlayShow()
    else
        OverlayHide()
    SaveSettings()
    HubRefresh()
}

OverlayShow() {
    global OvGui
    OverlayHide()
    OvGui := OverlayBuild()                      ; layered, click-through, never steals focus
    CaptureHide(OvGui.Hwnd)
    OverlayDraw()
    OverlayPlace()
    FpsSample(), GpuLoad()           ; prime the counters
    OverlayTick()
    SetTimer(OverlayTick, 1000)
    SetTimer(PingTick, 2000)
    if LyrOn
        SetTimer(LyrPoll, -300)
    PingTick()
}

OverlayHide() {
    global OvGui
    PmStop(true)
    SetTimer(OverlayTick, 0)
    SetTimer(PingTick, 0)
    SetTimer(LyrPoll, 0), SetTimer(LyrAnim, 0)
    LyrReset()
    if OvGui
        try OvGui.Destroy()
    OvGui := ""
}

OverlayPlace() {
    if !OvGui
        return
    MonitorGetWorkArea(MonitorGetPrimary(), &l, &tp, &r, &b)
    WinGetPos(, , &w, &h, "ahk_id " OvGui.Hwnd)
    if IsInteger(OvX) && IsInteger(OvY) && OnScreen(OvX, OvY)   ; exact spot you dragged it to
        return WinMove(OvX, OvY, , , "ahk_id " OvGui.Hwnd)
    m := 14
    x := InStr(OvCorner, "L") ? l + m : r - w - m
    y := InStr(OvCorner, "T") ? tp + m : b - h - m
    WinMove(x, y, , , "ahk_id " OvGui.Hwnd)
}

; ---- move mode: overlay becomes draggable until you save the position
global OvMoving := false

OverlayMoveStart() {
    global OvMoving, OvOn
    if !OvGui {
        OvOn := true
        OverlayShow()
    }
    OvMoving := true
    WinSetExStyle("-0x20", "ahk_id " OvGui.Hwnd)        ; clickable while moving
    OverlayDraw()
    Toast("DRAG THE OVERLAY", "Put it anywhere, then press SAVE POSITION", Clr.cyan)
    HubRefresh()
}

OverlayMoveSave() {
    global OvMoving, OvX, OvY
    if !OvGui || !OvMoving
        return Toast("NOT MOVING", "Press MOVE first", Clr.dim)
    WinGetPos(&x, &y, , , "ahk_id " OvGui.Hwnd)
    OvX := x, OvY := y, OvMoving := false
    WinSetExStyle("+0x20", "ahk_id " OvGui.Hwnd)        ; click-through again
    OverlayDraw()
    SaveSettings()
    Toast("POSITION SAVED", x ", " y, Clr.ok)
    HubRefresh()
}

SetOvOpacity(v) {
    global OvOpacity
    OvOpacity := v
    if OvGui
        OverlayDraw()
    SaveSettings()
}

global FpsHist := []

OverlayTick() {
    global OvLastFps, OvLastFpsT, OvLastCpu, OvLastGpu
    if !OvGui
        return
    cpu := CpuLoad(), ram := RamLoad(), gpu := GpuLoad()
    OvTrackApp()
    fps := -1, src := "screen"
    if OvApp.pid && PmEnsure(OvApp.pid) {          ; real FPS of the app you're in (ETW)
        f := PmFps()
        if f >= 0
            fps := f, src := "app"
    }
    if fps < 0 {
        fps := FpsSample()
        ; fullscreen games skip Windows' compositor, so screen FPS is meaningless there
        if fps < 10 || (OvApp.pid && IsFullscreen(WinExist("ahk_pid " OvApp.pid)))
            fps := -2
    } else
        FpsSample()
    OvCtl["time"].Text := FormatTime(, "HH:mm:ss")
    gname := OvApp.pid ? SteamGameName(OvApp.pid) : ""
    OvCtl["app"].Text := OvApp.pid ? "> " StrUpper(SubStr(gname != "" ? gname : SessName(OvApp.exe), 1, 20)) : "NEXUS // LIVE"
    if fps = -2 {
        OvCtl["fps"].Text := "--"
        OvCtl["fps"].SetFont("c" Clr.dim)
        OvCtl["avg"].Text := !A_IsAdmin ? "need admin" : "no frames"
    } else if fps >= 0 {
        FpsHist.Push(fps)
        while FpsHist.Length > 30          ; average over the last 30 seconds
            FpsHist.RemoveAt(1)
        sum := 0
        for v in FpsHist
            sum += v
        OvCtl["fps"].Text := fps
        OvCtl["avg"].Text := "avg " Round(sum / FpsHist.Length) (src = "app" ? "" : " *")
        OvCtl["fps"].SetFont("c" (fps >= 55 ? Clr.text : fps >= 30 ? Clr.warn : Clr.off))
    }
    OvCtl["cpu"].Text := "CPU " Bar(cpu) Format("{:4}", cpu) "%"
    if PmGpu >= 0 && PM.pid
        gpu := PmGpu                             ; the game's own GPU busy time
    if fps >= 0 && src = "app"
        OvLastFps := fps, OvLastFpsT := A_TickCount
    OvLastCpu := cpu, OvLastGpu := gpu
    OvCtl["gpu"].Text := "GPU " Bar(gpu) Format("{:4}", gpu) "%"
    OvCtl["ram"].Text := "RAM " Bar(ram) Format("{:4}", ram) "%"
    OvCtl["cpu"].SetFont("c" (cpu >= 85 ? Clr.warn : Clr.cyan))
    OvCtl["gpu"].SetFont("c" (gpu >= 90 ? Clr.warn : Clr.cyan))
    OvCtl["ram"].SetFont("c" (ram >= 85 ? Clr.warn : Clr.cyan))
    OvCtl["ses"].Text := "UP " FmtUp(A_TickCount // 1000)          ; PC uptime, same as Task Manager
    if OvGui
        KeepOnTop(OvGui.Hwnd)                                       ; other always-on-top windows can push it down
    OvCtl["afk"].Text := AfkOn ? "ANTI-AFK ON  ·  next " AfkNextIn() "s" : ""
    OverlayDraw()
}

; Frames Windows actually put on screen per second (DWM). Matches the game in
; windowed / borderless mode, capped at your monitor's refresh rate.
FpsSample() {
    static lastFrames := -1, lastTick := 0
    info := Buffer(292, 0)
    NumPut("UInt", 292, info)
    if DllCall("dwmapi\DwmGetCompositionTimingInfo", "Ptr", 0, "Ptr", info) != 0
        return -1
    frames := NumGet(info, 56, "Int64"), now := A_TickCount
    fps := -1
    if lastFrames >= 0 && now > lastTick
        fps := Round((frames - lastFrames) * 1000 / (now - lastTick))
    lastFrames := frames, lastTick := now
    return fps
}

; GPU 3D engine usage from Windows performance counters
; GPU 3D usage from Windows' performance counters. The counter list is rebuilt every
; 10 s, because Windows only includes apps that were running when it was created.
GpuLoad() {
    static lib := DllCall("LoadLibrary", "Str", "pdh", "Ptr")   ; keep pdh.dll loaded (else handles die)
    static q := 0, c := 0, built := 0, last := 0, dead := false, logged := 0
    if dead
        return 0
    if !q || A_TickCount - built > 10000 {
        if q
            DllCall("pdh\PdhCloseQuery", "Ptr", q)
        q := 0, c := 0
        rc := DllCall("pdh\PdhOpenQueryW", "Ptr", 0, "UPtr", 0, "Ptr*", &q)
        if rc != 0 {
            NxLog("GPU open failed rc=" Format("0x{:X}", rc & 0xFFFFFFFF))
            dead := true
            return 0
        }
        rc := DllCall("pdh\PdhAddEnglishCounterW", "Ptr", q, "Str", "\GPU Engine(*engtype_3D)\Utilization Percentage", "UPtr", 0, "Ptr*", &c)
        if rc != 0 {
            NxLog("GPU add counter failed rc=" Format("0x{:X}", rc & 0xFFFFFFFF))
            DllCall("pdh\PdhCloseQuery", "Ptr", q)
            q := 0, dead := true
            return 0
        }
        DllCall("pdh\PdhCollectQueryData", "Ptr", q)
        built := A_TickCount
        return last                              ; needs a second sample before it has a value
    }
    rc1 := DllCall("pdh\PdhCollectQueryData", "Ptr", q)
    size := 0, count := 0
    rc2 := DllCall("pdh\PdhGetFormattedCounterArrayW", "Ptr", c, "UInt", 0x8200, "UInt*", &size, "UInt*", &count, "Ptr", 0)
    if logged < 6
        NxLog("GPU collect rc=" Format("0x{:X}", rc1 & 0xFFFFFFFF) " sizecall rc=" Format("0x{:X}", rc2 & 0xFFFFFFFF) " size=" size " count=" count)
    if !size
        return last
    buf := Buffer(size, 0)
    if DllCall("pdh\PdhGetFormattedCounterArrayW", "Ptr", c, "UInt", 0x8200, "UInt*", &size, "UInt*", &count, "Ptr", buf) != 0
        return last
    total := 0.0
    step := A_PtrSize = 8 ? 24 : 16
    vOff := A_PtrSize = 8 ? 16 : 8
    loop count {
        ofs := (A_Index - 1) * step
        if NumGet(buf, ofs + A_PtrSize, "UInt") <= 1       ; CStatus: valid data only
            total += NumGet(buf, ofs + vOff, "Double")
    }
    last := Max(0, Min(100, Round(total)))
    if logged++ < 6
        NxLog("GPU items=" count " total=" Round(total, 2))
    return last
}

; Ping to 1.1.1.1 (Cloudflare) - shows your connection's delay
PingTick() {
    static icmp := 0, ip := 0
    if !OvGui
        return
    if !icmp {
        DllCall("LoadLibrary", "Str", "iphlpapi", "Ptr")
        DllCall("LoadLibrary", "Str", "ws2_32", "Ptr")
        icmp := DllCall("iphlpapi\IcmpCreateFile", "Ptr")
        ip := DllCall("ws2_32\inet_addr", "AStr", "1.1.1.1", "UInt")
    }
    ms := -1, srcTxt := "NET"
    if OvApp.pid && (appIp := AppRemoteIP(OvApp.pid)) {
        ms := IcmpPing(icmp, appIp, 500)        ; the server the app is talking to
        if ms >= 0
            srcTxt := "APP"
    }
    if ms < 0
        ms := IcmpPing(icmp, ip, 600)           ; fallback: general internet ping
    OvCtl["pingSrc"].Text := srcTxt
    if ms >= 0 {
        OvCtl["ping"].Text := ms
        OvCtl["ping"].SetFont("c" (ms < 60 ? Clr.ok : ms < 120 ? Clr.warn : Clr.off))
    } else {
        OvCtl["ping"].Text := "x"
        OvCtl["ping"].SetFont("c" Clr.off)
    }
    OverlayDraw()
}

IcmpPing(icmp, ip, timeout) {
    reply := Buffer(128, 0), data := Buffer(8, 0)
    n := DllCall("iphlpapi\IcmpSendEcho", "Ptr", icmp, "UInt", ip, "Ptr", data, "UShort", 8, "Ptr", 0, "Ptr", reply, "UInt", 128, "UInt", timeout)
    return (n && NumGet(reply, 4, "UInt") = 0) ? NumGet(reply, 8, "UInt") : -1
}

; ---- which app the overlay is measuring: the last real app you had focused
global OvApp := {pid: 0, exe: ""}

OvTrackApp() {
    try {
        hwnd := WinExist("A")
        pid := WinGetPID(hwnd), exe := StrLower(WinGetProcessName(hwnd))
    } catch
        return
    if SessSkip.Has(exe) || (Hub && hwnd = Hub.Hwnd)
        return
    if pid != OvApp.pid
        OvApp.pid := pid, OvApp.exe := exe, FpsHist.Length := 0
}

; most-used internet server of a process (from its TCP connections)
AppRemoteIP(pid) {
    static lastPid := 0, lastIp := 0, lastT := 0
    if pid = lastPid && A_TickCount - lastT < 8000
        return lastIp
    size := 0
    DllCall("iphlpapi\GetExtendedTcpTable", "Ptr", 0, "UInt*", &size, "Int", 0, "UInt", 2, "UInt", 5, "UInt", 0)
    buf := Buffer(size + 4096, 0)
    size := buf.Size
    if DllCall("iphlpapi\GetExtendedTcpTable", "Ptr", buf, "UInt*", &size, "Int", 0, "UInt", 2, "UInt", 5, "UInt", 0) != 0
        return 0
    counts := Map()
    loop NumGet(buf, 0, "UInt") {
        off := 4 + (A_Index - 1) * 24
        if NumGet(buf, off + 20, "UInt") != pid || NumGet(buf, off, "UInt") != 5     ; this app, ESTABLISHED
            continue
        ip := NumGet(buf, off + 12, "UInt"), a := ip & 0xFF, b := (ip >> 8) & 0xFF
        if a = 0 || a = 127 || a = 10 || (a = 192 && b = 168) || (a = 172 && b >= 16 && b <= 31) || (a = 169 && b = 254)
            continue
        counts[ip] := (counts.Has(ip) ? counts[ip] : 0) + 1
    }
    best := 0, bc := 0
    for ip, c in counts
        if c > bc
            best := ip, bc := c
    lastPid := pid, lastIp := best, lastT := A_TickCount
    return best
}

; ---- Real per-app FPS through Windows ETW (DXGI Present events - the same data PresentMon uses).
; A small helper script (nexus_etw.ahk, next to this file) does the tracing and writes "pid fps" once a second.
global PM := {pid: 0, target: 0, file: A_Temp "\nexus_etw.txt", started: 0, failed: 0, failedAt: 0}
global PmGpu := -1        ; kept for the overlay (GPU % comes from the performance counters)

; the tracing helper is written to %TEMP% from this text each time NEXUS starts it (so a synced folder can't hold an old copy)
global ETW_SRC := "
(
; NEXUS ETW FPS helper - counts DXGI Present calls of one process (same data PresentMon uses).
; Started by Nexus.ahk (needs admin).  Usage: nexus_etw.ahk <targetPid> <ownerPid>   |   nexus_etw.ahk stop
#Requires AutoHotkey v2.0
#SingleInstance Off
#NoTrayIcon

global SESSION := "NEXUS_ETW"
global OUTF := A_Temp "\nexus_etw.txt"
global LOGF := A_Temp "\nexus_etw_log.txt"
global props := Buffer(1024, 0)
global tgt := 0, owner := 0, cnt := 0, t0 := A_TickCount, wrote := 0, hist := Map(), total := 0, pres := Map(), cntK := 0, kinds := Map(), nclass := 0, perKey := Map()

EtLog(s) {
    try FileAppend(FormatTime(, "HH:mm:ss") "  " s "``n", LOGF)
}

InitProps() {
    global props
    DllCall("RtlZeroMemory", "Ptr", props, "UPtr", 1024)
    NumPut("UInt", 1024, props, 0)           ; Wnode.BufferSize
    NumPut("UInt", 1, props, 40)             ; ClientContext = QPC timestamps
    NumPut("UInt", 0x00020000, props, 44)    ; WNODE_FLAG_TRACED_GUID
    NumPut("UInt", 64, props, 48)            ; buffer size (KB)
    NumPut("UInt", 4, props, 52)             ; min buffers
    NumPut("UInt", 16, props, 56)            ; max buffers
    NumPut("UInt", 0x100, props, 64)         ; EVENT_TRACE_REAL_TIME_MODE
    NumPut("UInt", 1, props, 68)             ; flush every second
    NumPut("UInt", 120, props, 116)          ; LoggerNameOffset
    StrPut(SESSION, props.Ptr + 120, "UTF-16")
}

StopSession() {
    InitProps()
    return DllCall("advapi32\ControlTraceW", "UInt64", 0, "WStr", SESSION, "Ptr", props, "UInt", 1, "UInt")
}

Classify(rec, id) {
    global nclass
    sz := 0
    task := "", op := "", nm := ""
    DllCall("tdh\TdhGetEventInformation", "Ptr", rec, "UInt", 0, "Ptr", 0, "Ptr", 0, "UInt*", &sz, "UInt")
    if sz > 0 && sz < 65536 {
        buf := Buffer(sz, 0)
        if !DllCall("tdh\TdhGetEventInformation", "Ptr", rec, "UInt", 0, "Ptr", 0, "Ptr", buf, "UInt*", &sz, "UInt") {
            o := NumGet(buf, 68, "UInt")
            if o && o < sz
                task := StrGet(buf.Ptr + o, "UTF-16")
            o := NumGet(buf, 72, "UInt")
            if o && o < sz
                op := StrGet(buf.Ptr + o, "UTF-16")
            o := NumGet(buf, 92, "UInt")
            if o && o < sz
                nm := StrGet(buf.Ptr + o, "UTF-16")
        }
    }
    full := task " " op " " nm
    cls := 0
    if InStr(full, "QueuePacket") {          ; DX12 queue packets: one per frame too, only used if no swapchain Present is seen
        if InStr(full, "Present") && InStr(op, "Start")
            cls := 2
    } else if InStr(full, "Present") && !InStr(full, "History") {
        if InStr(op, "Start")
            cls := 1
        else if InStr(op, "Info")
            cls := 2
    }
    if full = "  " && (id = 42 || id = 55)
        cls := 1
    else if full = "  " && id = 184
        cls := 2
    if nclass++ < 80
        EtLog("event " id ": task=[" task "] op=[" op "] name=[" nm "] class=" cls)
    return cls
}

OnEvent(rec) {
    global cnt, t0, wrote, total, hist, pres, cntK, kinds, perKey
    epid := NumGet(rec, 12, "UInt")
    total++
    if wrote < 6 {                           ; diagnostics: event ids of the target, events per pid
        k := epid = tgt ? "T/" NumGet(rec, 40, "UShort") : "p" epid
        hist[k] := hist.Get(k, 0) + 1
    }
    if epid = tgt {                          ; which of the target's events are "Present"? (asked from Windows itself via TDH)
        id := NumGet(rec, 40, "UShort")
        key := NumGet(rec, 24, "UInt") "/" id
        cls := kinds.Get(key, -1)
        if cls = -1 {
            cls := Classify(rec, id)
            kinds[key] := cls
        }
        if cls                               ; count each event type on its own: some games send 2 per frame
            perKey[key] := perKey.Get(key, 0) + 1
    }
    now := A_TickCount
    if now - t0 >= 1000 {
        cnt := 0, cntK := 0
        for k2, n2 in perKey {               ; one frame = the busiest single Present event, never the sum
            if kinds.Get(k2, 0) = 1
                cnt := Max(cnt, n2)
            else
                cntK := Max(cntK, n2)
        }
        perKey := Map()
        fps := Round((cnt ? cnt : cntK) * 1000 / (now - t0))
        cnt := 0, cntK := 0, t0 := now
        try {
            f := FileOpen(OUTF, "w")
            f.Write(tgt " " fps)
            f.Close()
        }
        if wrote < 6 {
            line := "fps " fps "  events=" total "  top(pid/id=n):"
            used := Map()
            loop 14 {
                bk := "", bn := 0
                for k, n in hist
                    if n > bn && !used.Has(k)
                        bk := k, bn := n
                if bk = ""
                    break
                used[bk] := 1
                line .= " " bk "=" bn
            }
            EtLog(line)
            hist := Map(), pres := Map()
        }
        wrote++
        total := 0
        if !ProcessExist(tgt) || (owner && !ProcessExist(owner))
            Run('"' A_AhkPath '" "' A_ScriptFullPath '" stop', A_Temp, "Hide")
    }
}

if A_Args.Length && A_Args[1] = "stop" {
    StopSession()
    ExitApp()
}

tgt := A_Args.Length ? Integer(A_Args[1]) : 0
if A_Args.Length >= 3
    LOGF := A_Args[3] "\nexus_etw_log.txt"
owner := A_Args.Length >= 2 ? Integer(A_Args[2]) : 0
if !tgt
    ExitApp()
try FileDelete(OUTF)
try {
    if FileExist(LOGF) && FileGetSize(LOGF) > 20000
        FileDelete(LOGF)
}
EtLog("start target=" tgt " (" (ProcessExist(tgt) ? ProcessGetName(tgt) : "?") ") owner=" owner " admin=" A_IsAdmin)

InitProps()
h := 0
err := DllCall("advapi32\StartTraceW", "UInt64*", &h, "WStr", SESSION, "Ptr", props, "UInt")
if err = 183 {                                ; an old session is still around
    StopSession()
    InitProps()
    h := 0
    err := DllCall("advapi32\StartTraceW", "UInt64*", &h, "WStr", SESSION, "Ptr", props, "UInt")
}
if err {
    EtLog("StartTrace failed: " err (err = 5 ? " (access denied - run NEXUS as admin)" : ""))
    ExitApp()
}
guid := Buffer(16, 0)
DllCall("ole32\CLSIDFromString", "WStr", "{CA11C036-0102-4A2D-A6AD-F03CFED5D3C9}", "Ptr", guid)   ; Microsoft-Windows-DXGI
err := DllCall("advapi32\EnableTraceEx2", "UInt64", h, "Ptr", guid, "UInt", 1, "UChar", 5
    , "Int64", -1, "Int64", 0, "UInt", 0, "Ptr", 0, "UInt")
if err {
    EtLog("EnableTraceEx2 DXGI failed: " err)
    StopSession()
    ExitApp()
}
DllCall("ole32\CLSIDFromString", "WStr", "{802EC45A-1E99-4B83-9920-87C98277BA9D}", "Ptr", guid)   ; Microsoft-Windows-DxgKrnl
err := DllCall("advapi32\EnableTraceEx2", "UInt64", h, "Ptr", guid, "UInt", 1, "UChar", 5
    , "Int64", 0x8000000, "Int64", 0, "UInt", 0, "Ptr", 0, "UInt")
EtLog("DxgKrnl enable: " err)

nameBuf := Buffer((StrLen(SESSION) + 1) * 2, 0)
StrPut(SESSION, nameBuf, "UTF-16")
lf := Buffer(448, 0)                          ; EVENT_TRACE_LOGFILEW (x64)
NumPut("Ptr", nameBuf.Ptr, lf, 8)             ; LoggerName
NumPut("UInt", 0x10000100, lf, 28)            ; REAL_TIME | EVENT_RECORD
cb := CallbackCreate(OnEvent, "F", 1)
NumPut("Ptr", cb, lf, 424)                    ; EventRecordCallback
ht := DllCall("advapi32\OpenTraceW", "Ptr", lf, "UInt64")
if ht = 0xFFFFFFFFFFFFFFFF || ht = 0xFFFFFFFF {
    EtLog("OpenTrace failed: " A_LastError)
    StopSession()
    ExitApp()
}
EtLog("tracing")
harr := Buffer(8, 0)
NumPut("UInt64", ht, harr)
r := DllCall("advapi32\ProcessTrace", "Ptr", harr, "UInt", 1, "Ptr", 0, "Ptr", 0, "UInt")
EtLog("ProcessTrace ended: " r)
DllCall("advapi32\CloseTrace", "UInt64", ht)
StopSession()
ExitApp()
)"

EtwHelper() {
    static path := A_Temp "\nexus_etw_helper.ahk", done := false
    if !done {
        done := true
        try FileDelete(path)
        try FileAppend(ETW_SRC "`n", path, "UTF-8-RAW")
    }
    return path
}

PmEnsure(pid) {
    helper := EtwHelper()
    if PM.failed = pid && A_TickCount - PM.failedAt < 30000
        return false
    if PM.pid && ProcessExist(PM.pid) && PM.target = pid
        return true
    if PM.target = pid && PM.pid {                  ; helper quit straight away
        NxLog("ETW helper exited early (pid " PM.pid ") - see nexus_etw_log.txt")
        PmFailed()
        return false
    }
    PmStop()
    try FileDelete(PM.file)
    try {
        npid := RunQuiet('"' A_AhkPath '" "' helper '" ' pid ' ' DllCall("GetCurrentProcessId") ' "' A_ScriptDir '"', A_Temp)
        if !npid
            throw Error("start failed")
        NxLog("ETW start: target " pid " helper " npid " admin=" A_IsAdmin)
        PM.pid := npid, PM.target := pid, PM.started := A_TickCount
        return true
    }
    return false
}

PmFailed() {
    static told := false
    PM.failed := PM.target, PM.failedAt := A_TickCount
    PmStop()
    if !told && !A_IsAdmin {
        told := true
        Toast("PER-APP FPS NEEDS ADMIN", "Run NEXUS as administrator (showing screen FPS for now)", Clr.warn)
    }
}

; final = true when NEXUS closes: also end the ETW session itself
PmStop(final := false) {
    if PM.pid
        try ProcessClose(PM.pid)
    if final && (h := EtwHelper())
        if spid := RunQuiet('"' A_AhkPath '" "' h '" stop', A_Temp)
            ProcessWaitClose(spid, 3)
    PM.pid := 0, PM.target := 0
}

; FPS of the tracked app over the last second (-1 = no data yet)
PmFps() {
    if !FileExist(PM.file) {
        if A_TickCount - PM.started > 6000 {
            NxLog("ETW no output after 6s, helper running=" (ProcessExist(PM.pid) ? 1 : 0))
            PmFailed()
        }
        return -1
    }
    try {
        txt := Trim(FileRead(PM.file))
        age := DateDiff(A_Now, FileGetTime(PM.file, "M"), "Seconds")
    } catch
        return -1
    p := StrSplit(txt, " ")
    if p.Length < 2 || p[1] != PM.target || age > 3 || !IsInteger(p[2])
        return -1
    return p[2] > 0 ? Integer(p[2]) : -1
}

; small diagnostic log next to the script (capped, so it never grows big)
NxLog(msg) {
    static f := A_ScriptDir "\nexus_debug.txt", count := 0
    if ++count > 300
        return
    if count = 1
        try FileDelete(f)
    try FileAppend(FormatTime(, "HH:mm:ss") "  " msg "`n", f, "UTF-8")
}

Bar(p) {
    n := Round(p / 10)
    return StrRepeat("█", n) StrRepeat("░", 10 - n)
}

StrRepeat(s, n) => n > 0 ? StrReplace(Format("{:" n "}", ""), " ", s) : ""

CpuLoad() {
    static pI := 0, pK := 0, pU := 0
    i := 0, k := 0, u := 0
    DllCall("GetSystemTimes", "Int64*", &i, "Int64*", &k, "Int64*", &u)
    dI := i - pI, dT := (k - pK) + (u - pU)
    pI := i, pK := k, pU := u
    return dT > 0 ? Max(0, Min(100, Round((dT - dI) * 100 / dT))) : 0
}

RamLoad() {
    ms := Buffer(64, 0)
    NumPut("UInt", 64, ms)
    DllCall("GlobalMemoryStatusEx", "Ptr", ms)
    return NumGet(ms, 4, "UInt")
}

; ==== WINDOWS (always on top + see-through) ==================================

global OnTop := Map()      ; hwnd -> {border, inner}
global TransSet := Map()   ; hwnd -> true (windows we made see-through)

ToggleOnTop(*) {
    hwnd := WinExist("A")
    if !hwnd || (Hub && hwnd = Hub.Hwnd)
        return
    title := WinGetTitle(hwnd)
    if OnTop.Has(hwnd) {
        UnpinTop(hwnd)
        Toast("NOT ON TOP", SubStr(title, 1, 44), Clr.dim)
    } else {
        WinSetAlwaysOnTop(1, hwnd)
        b := ""
        if false {                      ; outline disabled on request
            b := Gui("+AlwaysOnTop -Caption +ToolWindow +E0x20 +E0x08000000 -DPIScale")
            b.BackColor := Clr.cyan
            b.MarginX := 0, b.MarginY := 0
            inner := b.Add("Text", "x3 y3 w10 h10 Background010101")
            b.Show("NA x-4000 y-4000 w20 h20")
            WinSetTransColor("010101", "ahk_id " b.Hwnd)
            b := {gui: b, inner: inner}
        }
        OnTop[hwnd] := b
        OnTopTick()
        SetTimer(OnTopTick, 60)
        Toast("PINNED ON TOP", SubStr(title, 1, 44), Clr.cyan)
    }
    HubRefresh()
}

UnpinTop(hwnd) {
    if !OnTop.Has(hwnd)
        return
    b := OnTop[hwnd]
    try WinSetAlwaysOnTop(0, hwnd)
    if IsObject(b)
        try b.gui.Destroy()
    OnTop.Delete(hwnd)
    if !OnTop.Count
        SetTimer(OnTopTick, 0)
    HubRefresh()
}

OnTopTick() {
    for hwnd, b in OnTop.Clone() {
        if !WinExist(hwnd) {
            UnpinTop(hwnd)
            continue
        }
        if !IsObject(b)
            continue
        if WinGetMinMax(hwnd) = -1 {
            b.gui.Hide()
            continue
        }
        WinRect(hwnd, &x, &y, &w, &h)
        b.gui.Show("NA x" (x - 3) " y" (y - 3) " w" (w + 6) " h" (h + 6))
        b.inner.Move(3, 3, w, h)
    }
}

TransStep(dir, hwnd := 0) {
    if !hwnd
        MouseGetPos(, , &hwnd)
    if !hwnd || hwnd = WinExist("ahk_class Progman") || hwnd = WinExist("ahk_class Shell_TrayWnd")
        return
    cur := WinGetTransparent(hwnd)
    cur := cur = "" ? 255 : cur
    nv := Max(30, Min(255, cur + dir * 25))
    if nv >= 255 {
        WinSetTransparent("Off", hwnd)
        if TransSet.Has(hwnd)
            TransSet.Delete(hwnd)
    } else {
        WinSetTransparent(nv, hwnd)
        TransSet[hwnd] := true
    }
    MouseGetPos(&mx, &my)
    ToolTip("OPACITY  " Round(nv / 255 * 100) "%", mx + 18, my + 18)
    SetTimer(() => ToolTip(), -700)
}

TransReset(hwnd := 0) {
    if !hwnd
        MouseGetPos(, , &hwnd)
    if hwnd {
        try WinSetTransparent("Off", hwnd)
        if TransSet.Has(hwnd)
            TransSet.Delete(hwnd)
    }
    ToolTip("OPACITY  100%")
    SetTimer(() => ToolTip(), -700)
}

TransResetAll() {
    n := 0
    for hwnd in TransSet {
        try {
            WinSetTransparent("Off", hwnd)
            n++
        }
    }
    TransSet.Clear()
    Toast("ALL WINDOWS SOLID", n " window" (n = 1 ? "" : "s") " reset", Clr.ok)
}

; ==== ANTI-AFK ===============================================================
; Presses a key in your game every X seconds while you're away.

global AfkOn := false, AfkLast := 0, AfkCount := 0
global AfkActions := ["Jump (Space)", "Walk (W tap)", "Turn camera (arrows)", "Mouse nudge", "Click"]

ToggleAfk(*) {
    global AfkOn, AfkLast, AfkCount
    if !AfkOn && AfkTarget = ""
        return Toast("PICK A GAME FIRST", "Set the game on the ANTI-AFK page", Clr.warn)
    AfkOn := !AfkOn
    AfkLast := A_TickCount, AfkCount := 0
    SetTimer(AfkTick, AfkOn ? 1000 : 0)
    Toast(AfkOn ? "ANTI-AFK ON" : "ANTI-AFK OFF", AfkOn ? AfkAction " every " AfkInterval "s in " AfkTarget : "Stopped", AfkOn ? Clr.ok : Clr.dim)
    HubRefresh()
}

AfkNextIn() => Max(0, AfkInterval - (A_TickCount - AfkLast) // 1000)

AfkTick() {
    global AfkLast, AfkCount
    if !AfkOn
        return
    if AfkNextIn() > 0 || !WinExist("ahk_exe " AfkTarget)
        return
    if AfkIdleOnly && A_TimeIdlePhysical < AfkInterval * 1000 {
        AfkLast := A_TickCount - A_TimeIdlePhysical   ; count from when you last touched the PC
        return
    }
    active := WinExist("A")
    gameActive := WinActive("ahk_exe " AfkTarget)
    if !gameActive {
        if !AfkFocus
            return            ; wait until the game is focused
        WinActivate("ahk_exe " AfkTarget)
        if !WinWaitActive("ahk_exe " AfkTarget, , 1)
            return
        Sleep(150)
    }
    AfkDo()
    AfkCount++
    AfkLast := A_TickCount
    if !gameActive && active
        try WinActivate(active)
    if Hub && CurPage = "afk"
        AfkRefresh()
}

AfkDo() {
    switch AfkAction {
        case "Walk (W tap)":
            Send("{w down}"), Sleep(120), Send("{w up}")
            Sleep(80)
            Send("{s down}"), Sleep(120), Send("{s up}")
        case "Turn camera (arrows)":
            Send("{Left down}"), Sleep(150), Send("{Left up}")
            Sleep(80)
            Send("{Right down}"), Sleep(150), Send("{Right up}")
        case "Mouse nudge":
            MouseMove(40, 0, 2, "R"), Sleep(60), MouseMove(-40, 0, 2, "R")
        case "Click":
            Click()
        default:
            Send("{Space down}"), Sleep(90), Send("{Space up}")
    }
}

; ==== SESSIONS (playtime log) ================================================

global SessData := Map(), SessDirty := false, SessView := "today"
global SessSkip := Map("explorer.exe", 1, "autohotkey64.exe", 1, "autohotkey.exe", 1, "autohotkey32.exe", 1
    , "lockapp.exe", 1, "searchhost.exe", 1, "shellexperiencehost.exe", 1, "startmenuexperiencehost.exe", 1
    , "applicationframehost.exe", 1, "textinputhost.exe", 1, "searchapp.exe", 1)
global SessNames := Map("robloxplayerbeta.exe", "Roblox", "robloxstudiobeta.exe", "Roblox Studio"
    , "beamng.drive.x64.exe", "BeamNG.drive", "javaw.exe", "Minecraft (Java)", "chrome.exe", "Chrome"
    , "brave.exe", "Brave", "msedge.exe", "Edge", "firefox.exe", "Firefox", "discord.exe", "Discord"
    , "spotify.exe", "Spotify", "code.exe", "VS Code", "steam.exe", "Steam", "steamwebhelper.exe", "Steam"
    , "brawlhalla.exe", "Brawlhalla", "projectzomboid64.exe", "Project Zomboid", "unity.exe", "Unity"
    , "blender.exe", "Blender", "claude.exe", "Claude", "medal.exe", "Medal", "vlc.exe", "VLC")

SessLoad() {
    SessData.Clear()
    if !FileExist(SESSINI)
        return
    for day in StrSplit(IniRead(SESSINI), "`n") {
        if day = ""
            continue
        m := Map()
        m.CaseSense := "Off"
        for line in StrSplit(IniRead(SESSINI, day), "`n") {
            if p := InStr(line, "=")
                m[SubStr(line, 1, p - 1)] := Integer(SubStr(line, p + 1))
        }
        SessData[day] := m
    }
}

SessSave() {
    global SessDirty
    SessHrFlush()
    if !SessDirty
        return
    day := FormatTime(, "yyyy-MM-dd")
    if SessData.Has(day)
        for exe, secs in SessData[day]
            IniWrite(secs, SESSINI, day, exe)
    SessDirty := false
}

SessTick() {
    global SessDirty
    if !SessOn
        return
    try {
        hwnd := WinExist("A")
        if !hwnd
            return
        exe := StrLower(WinGetProcessName(hwnd))
    } catch
        return
    if exe = "" || SessSkip.Has(exe)
        return
    full := IsFullscreen(hwnd)
    if SessFullOnly && !full
        return
    if !full && A_TimeIdlePhysical > 300000      ; away for 5+ min (fullscreen games count anyway)
        return
    day := FormatTime(, "yyyy-MM-dd")
    if !SessData.Has(day) {
        m := Map()
        m.CaseSense := "Off"
        SessData[day] := m
    }
    d := SessData[day]
    d[exe] := (d.Has(exe) ? d[exe] : 0) + 5
    SessDirty := true
    SessHrAdd(exe, 5)
}

; ---- the same seconds, by hour of the day (for the "When you play" heatmap in the Activity page)
; One file per day in nexus_web\data\stats: hours-YYYY-MM-DD.tsv, lines  H <hour> <app> <seconds>
global SessHrs := Map(), SessHrDay := "", SessHrDirty := false

SessHrAdd(exe, secs) {
    global SessHrs, SessHrDay, SessHrDirty
    day := FormatTime(, "yyyy-MM-dd")
    if day != SessHrDay {
        SessHrFlush()                          ; save the old day first
        SessHrs := Map()
        SessHrDay := day
        SessHrLoad(day)                        ; carry on after a NEXUS restart
    }
    k := Integer(A_Hour) "`t" exe
    SessHrs[k] := (SessHrs.Has(k) ? SessHrs[k] : 0) + secs
    SessHrDirty := true
}

SessHrLoad(day) {
    f := A_ScriptDir "\nexus_web\data\stats\hours-" day ".tsv"
    if !FileExist(f)
        return
    try loop parse FileRead(f, "UTF-8"), "`n", "`r" {
        p := StrSplit(A_LoopField, "`t")
        if p.Length >= 4 && p[1] = "H"
            SessHrs[Integer(p[2]) "`t" p[3]] := Number(p[4])
    }
}

SessHrFlush() {
    global SessHrDirty
    if !SessHrDirty || SessHrDay = ""
        return
    t := ""
    for k, secs in SessHrs
        t .= "H`t" k "`t" Round(secs) "`n"
    try {
        DirCreate(A_ScriptDir "\nexus_web\data\stats")
        StatsWrite(A_ScriptDir "\nexus_web\data\stats\hours-" SessHrDay ".tsv", t)
        SessHrDirty := false
    }
}

SessName(exe) {
    exe := StrLower(exe)
    if SessNames.Has(exe)
        return SessNames[exe]
    n := RegExReplace(exe, "i)\.exe$")
    return StrUpper(SubStr(n, 1, 1)) SubStr(n, 2)
}

; Returns array of {name, secs, days, last} sorted high->low for the view
SessTotals(view) {
    tot := Map(), days := Map(), last := Map()
    tot.CaseSense := "Off", days.CaseSense := "Off", last.CaseSense := "Off"
    today := FormatTime(, "yyyy-MM-dd")
    if view = "week"
        since := FormatTime(DateAdd(A_Now, -6, "Days"), "yyyy-MM-dd")
    else if view = "month"
        since := FormatTime(DateAdd(A_Now, -29, "Days"), "yyyy-MM-dd")
    else if view = "all"
        since := "0000"
    else
        since := today
    for day, m in SessData {
        if StrCompare(day, since) < 0
            continue
        seen := Map()
        seen.CaseSense := "Off"
        for exe, secs in m {
            if secs <= 0
                continue
            name := SessName(exe)
            tot[name] := (tot.Has(name) ? tot[name] : 0) + secs
            if !seen.Has(name) {
                seen[name] := 1
                days[name] := (days.Has(name) ? days[name] : 0) + 1
            }
            if !last.Has(name) || StrCompare(day, last[name]) > 0
                last[name] := day
        }
    }
    ; sort by seconds, high to low (Sort on zero-padded keys)
    lines := ""
    for name, secs in tot
        lines .= Format("{:012}", secs) "`t" name "`n"
    arr := []
    for line in StrSplit(Sort(RTrim(lines, "`n"), "R"), "`n") {
        if line = ""
            continue
        p := StrSplit(line, "`t", , 2)
        arr.Push({name: p[2], secs: Integer(p[1]), days: days[p[2]], last: last[p[2]]})
    }
    return arr
}

SessReset() {
    if MsgBox("Delete the whole playtime log?", "NEXUS", "YesNo Icon!") != "Yes"
        return
    SessData.Clear()
    try FileDelete(SESSINI)
    HubRefresh()
}

; ==== LOCK (ghost mode: click-through app) ===================================
; Locks an app window so clicks go through it to whatever is behind
; (e.g. a video over your game). Reset puts everything back exactly.

global Ghosts := Map()     ; hwnd -> original state

GhostFindTarget() {
    if GhostTarget = ""
        return WinExist("A")
    ; prefer the app's biggest visible window
    best := 0, bestArea := 0
    for hwnd in WinGetList("ahk_exe " GhostTarget) {
        try {
            if WinGetTitle(hwnd) = "" || WinGetMinMax(hwnd) = -1
                continue
            WinGetPos(, , &w, &h, hwnd)
            if w * h > bestArea
                best := hwnd, bestArea := w * h
        }
    }
    return best
}

GhostToggle(*) {
    ; if the target is already locked -> unlock it
    for hwnd in Ghosts.Clone() {
        try p := WinGetProcessName(hwnd)
        catch
            p := ""
        if (GhostTarget != "" && p = GhostTarget) || (GhostTarget = "" && hwnd = WinExist("A"))
            return GhostUnlock(hwnd, true)
    }
    hwnd := GhostFindTarget()
    if !hwnd
        return Toast("APP NOT FOUND", GhostTarget = "" ? "No active window" : GhostTarget " isn't open", Clr.warn)
    if Hub && hwnd = Hub.Hwnd
        return Toast("PICK ANOTHER WINDOW", "Click the app you want to lock first", Clr.warn)
    if WinGetClass(hwnd) ~= "^(Progman|WorkerW|Shell_TrayWnd)$"
        return
    GhostLock(hwnd)
}

GhostLock(hwnd) {
    ex := WinGetExStyle(hwnd)
    Ghosts[hwnd] := {ex: ex, trans: WinGetTransparent(hwnd), top: (ex & 0x8) != 0, exe: WinGetProcessName(hwnd)}
    if GhostTop
        WinSetAlwaysOnTop(1, hwnd)
    ; click-through only: layered + transparent-to-clicks, opacity stays 100%
    WinSetExStyle("+0x80020", hwnd)
    if Ghosts[hwnd].trans = ""
        WinSetTransparent(255, hwnd)
    Toast("LOCKED  ·  GHOST MODE", Ghosts[hwnd].exe "  ·  clicks go through it  ·  " PrettyKey(ActionById("unlock").key) " resets", Clr.cyan)
    HubRefresh()
}

GhostUnlock(hwnd, announce := false) {
    if !Ghosts.Has(hwnd)
        return
    o := Ghosts[hwnd]
    Ghosts.Delete(hwnd)
    if WinExist(hwnd) {
        try {
            if o.trans = ""
                WinSetTransparent("Off", hwnd)
            WinSetExStyle(o.ex & ~0x8, hwnd)            ; on-top is restored below
            WinSetAlwaysOnTop(o.top ? 1 : 0, hwnd)
        }
    }
    if announce
        Toast("UNLOCKED", o.exe "  ·  back to normal", Clr.ok)
    HubRefresh()
}

GhostResetAll(*) {
    n := Ghosts.Count
    for hwnd in Ghosts.Clone()
        GhostUnlock(hwnd)
    Toast("LOCK RESET", n ? n " app" (n = 1 ? "" : "s") " back to normal" : "Nothing was locked", n ? Clr.ok : Clr.dim)
}

GhostResetQuiet() {
    for hwnd in Ghosts.Clone()
        GhostUnlock(hwnd)
}

; resize by 1px and back: makes video players re-fit their picture after the frame changes
GhostNudge(hwnd, x, y, w, h) {
    try {
        WinMove(x, y, w - 1, h - 1, hwnd)
        WinMove(x, y, w, h, hwnd)
    }
}


; start a hidden program WITHOUT Windows' "working in background" cursor (STARTF_FORCEOFFFEEDBACK)
RunQuiet(cmd, dir := "") {
    si := Buffer(A_PtrSize = 8 ? 104 : 68, 0)
    NumPut("UInt", si.Size, si, 0)
    NumPut("UInt", 0x81, si, A_PtrSize = 8 ? 60 : 44)          ; USESHOWWINDOW | FORCEOFFFEEDBACK
    NumPut("UShort", 0, si, A_PtrSize = 8 ? 64 : 48)           ; SW_HIDE
    pi := Buffer(A_PtrSize = 8 ? 24 : 16, 0)
    ok := DllCall("CreateProcessW", "Ptr", 0, "Str", cmd, "Ptr", 0, "Ptr", 0, "Int", 0, "UInt", 0x08000000
        , "Ptr", 0, dir = "" ? "Ptr" : "Str", dir = "" ? 0 : dir, "Ptr", si, "Ptr", pi)
    if !ok
        return 0
    DllCall("CloseHandle", "Ptr", NumGet(pi, 0, "Ptr")), DllCall("CloseHandle", "Ptr", NumGet(pi, A_PtrSize, "Ptr"))
    return NumGet(pi, A_PtrSize * 2, "UInt")
}


; ==== SORTER =================================================================
; Sorts Downloads (and optionally the Desktop) into folders by type.
; Junk (empty files, duplicates, old installers, dead downloads, already-extracted
; archives) goes to Downloads\_Delete me and is recommended for deletion.

global SortCats := Map(
    "Images",     "jpg jpeg png gif webp bmp tif tiff svg ico heic avif psd",
    "Videos",     "mp4 mkv mov avi webm wmv flv m4v",
    "Audio",      "mp3 wav flac ogg m4a aac wma opus",
    "Documents",  "pdf doc docx xls xlsx ppt pptx txt rtf odt ods odp csv md epub",
    "Archives",   "zip rar 7z tar gz bz2 xz iso",
    "Installers", "exe msi msix appx",
    "Code",       "py js ts html css json xml ahk java cpp c cs lua bat ps1 sh"
)
global ExtMap := Map()
ExtMap.CaseSense := "Off"
for cat, exts in SortCats
    for e in StrSplit(exts, " ")
        ExtMap[e] := cat
global PartialExt := Map()
PartialExt.CaseSense := "Off"
for e in ["crdownload", "part", "partial", "tmp", "download", "opdownload"]
    PartialExt[e] := 1

JunkFolder() => SortFolder "\_Delete me"

ToggleSorter(*) {
    global SortOn
    SortOn := !SortOn
    SetTimer(SorterTick, SortOn ? 5000 : 0)
    SaveSettings()
    if SortOn
        SortNow(false)
    HubRefresh()
}

SorterTick() => SortNow(false)

FileUnlocked(path) {
    try {
        h := FileOpen(path, "r-rwd")
        h.Close()
        return true
    }
    return false
}

; Returns why a file is junk, or "" if it isn't
JunkReason(folder, name, ext, size, ageSec) {
    if IniRead(INI, "JunkKeep", name, "") != ""
        return ""
    if size = 0
        return "Empty file (0 bytes)"
    if PartialExt.Has(ext)
        return ageSec > 86400 ? "Unfinished download" : ""
    if RegExMatch(ext, "i)^(exe|msi)$") && ageSec > 14 * 86400
        return "Old installer (" (ageSec // 86400) " days)"
    ; "name (1).ext" or "name - Copy.ext" / "name - Kopia.ext" with an identical original
    if RegExMatch(name, "i)^(.*?)(?: \(\d+\)| - (?:Copy|Kopia)(?: \(\d+\))?)(\.[^.]+)?$", &m) {
        orig := m[1] m[2]
        cat := ExtMap.Has(ext) ? ExtMap[ext] : ""
        for cand in [folder "\" orig, cat != "" ? folder "\" cat "\" orig : ""] {
            if cand != "" && FileExist(cand) && !InStr(FileExist(cand), "D")
                if FileGetSize(cand) = size
                    return "Duplicate of " orig
        }
    }
    if RegExMatch(ext, "i)^(zip|rar|7z)$") {
        SplitPath(name, , , , &base)
        if DirExist(folder "\" base) || DirExist(folder "\Archives\" base)
            return "Already extracted"
    }
    return ""
}

SortNow(manual := false) {
    folders := []
    if DirExist(SortFolder)
        folders.Push(SortFolder)
    if SortDesktop && DirExist(A_Desktop)
        folders.Push(A_Desktop)
    if !folders.Length {
        if manual
            Toast("SORTER", "Folder not found: " SortFolder, Clr.off)
        return
    }
    moved := 0, junk := 0
    for folder in folders {
        files := []
        loop files folder "\*", "F" {
            ext := A_LoopFileExt
            if InStr(A_LoopFileAttrib, "H") || InStr(A_LoopFileAttrib, "S")
                continue
            if RegExMatch(ext, "i)^(lnk|url|ini)$")      ; never touch shortcuts
                continue
            age := DateDiff(A_Now, A_LoopFileTimeModified, "Seconds")
            if age < 8                                     ; probably still downloading
                continue
            reason := JunkOn ? JunkReason(folder, A_LoopFileName, ext, A_LoopFileSize, age) : ""
            if reason = "" && !ExtMap.Has(ext)
                continue
            files.Push({path: A_LoopFileFullPath, name: A_LoopFileName, cat: reason = "" ? ExtMap[ext] : "", reason: reason, folder: folder})
        }
        ; leftover Chrome "scoped_dir..." folders older than a day -> junk
        if JunkOn {
            dirs := []
            loop files folder "\scoped_dir*", "D" {
                if DateDiff(A_Now, A_LoopFileTimeModified, "Hours") >= 24 && IniRead(INI, "JunkKeep", A_LoopFileName, "") = ""
                    dirs.Push({path: A_LoopFileFullPath, name: A_LoopFileName})
            }
            for d in dirs {
                try {
                    DirCreate(JunkFolder())
                    target := UniquePath(JunkFolder() "\" d.name)
                    DirMove(d.path, target)
                    SplitPath(target, &tname)
                    IniWrite("Leftover Chrome temp folder", INI, "Junk", tname)
                    junk++
                    SortLog.InsertAt(1, {time: FormatTime(, "HH:mm:ss"), name: d.name, cat: "DELETE ME"})
                }
            }
        }
        ; installers that were sorted earlier and are now old
        if JunkOn && folder = SortFolder && DirExist(SortFolder "\Installers") {
            loop files SortFolder "\Installers\*", "F" {
                days := DateDiff(A_Now, A_LoopFileTimeModified, "Days")
                if days >= 14 && IniRead(INI, "JunkKeep", A_LoopFileName, "") = ""
                    files.Push({path: A_LoopFileFullPath, name: A_LoopFileName, cat: "", reason: "Old installer (" days " days)", folder: folder})
            }
        }
        for f in files {
            if !FileUnlocked(f.path)
                continue
            dest := f.reason != "" ? JunkFolder() : f.folder "\" f.cat
            try DirCreate(dest)
            target := UniquePath(dest "\" f.name)
            try {
                FileMove(f.path, target)
                if f.reason != "" {
                    SplitPath(target, &tname)
                    IniWrite(f.reason, INI, "Junk", tname)
                    junk++
                } else
                    moved++
                SortLog.InsertAt(1, {time: FormatTime(, "HH:mm:ss"), name: f.name, cat: f.reason != "" ? "DELETE ME" : f.cat})
            }
        }
    }
    while SortLog.Length > 200
        SortLog.Pop()
    if junk
        Toast("FOUND " junk " JUNK FILE" (junk = 1 ? "" : "S"), "Recommended to delete  ·  hub › AUTO-SORTER", Clr.warn)
    else if moved
        Toast("SORTED " moved " FILE" (moved = 1 ? "" : "S"), "Files moved into folders", Clr.pink)
    else if manual
        Toast("NOTHING TO SORT", "Already clean", Clr.dim)
    if moved || junk || manual
        HubRefresh()
}

; Files waiting in the junk folder: [{name, path, size, reason}]
JunkList() {
    out := []
    for it in DeepResults                        ; found by the deep scan (still in place)
        if FileExist(it.path)
            out.Push(it)
    if !DirExist(JunkFolder())
        return out
    loop files JunkFolder() "\*", "F"
        out.Push({name: A_LoopFileName, path: A_LoopFileFullPath, size: A_LoopFileSize, dir: false
            , reason: IniRead(INI, "Junk", A_LoopFileName, "Junk")})
    loop files JunkFolder() "\*", "D" {         ; junk folders (e.g. scoped_dir)
        size := 0
        loop files A_LoopFileFullPath "\*", "FR"
            size += A_LoopFileSize
        out.Push({name: A_LoopFileName, path: A_LoopFileFullPath, size: size, dir: true
            , reason: IniRead(INI, "Junk", A_LoopFileName, "Junk folder")})
    }
    return out
}

JunkDelete(items) {
    n := 0, bytes := 0
    for it in items {
        try {
            FileRecycle(it.path)
            if !it.HasOwnProp("deep")
                IniDelete(INI, "Junk", it.name)
            n++, bytes += it.size
        }
    }
    Toast("DELETED " n " FILE" (n = 1 ? "" : "S"), FormatBytes(bytes) " moved to the recycle bin", Clr.ok)
    HubRefresh()
}

JunkKeep(items) {
    for it in items {
        if it.HasOwnProp("deep") {               ; deep-scan hits stay where they are
            IniWrite(1, INI, "JunkKeep", it.path)
            continue
        }
        SplitPath(it.name, , , &ext)
        dest := it.dir ? SortFolder : SortFolder (ExtMap.Has(ext) ? "\" ExtMap[ext] : "")
        try {
            DirCreate(dest)
            target := UniquePath(dest "\" it.name)
            if it.dir
                DirMove(it.path, target)
            else
                FileMove(it.path, target)
            SplitPath(target, &tname)
            IniWrite(1, INI, "JunkKeep", tname)
            IniDelete(INI, "Junk", it.name)
        }
    }
    Toast("KEPT", items.Length " file" (items.Length = 1 ? "" : "s") " moved back and won't be flagged again", Clr.cyan)
    HubRefresh()
}

UniquePath(p) {
    if !FileExist(p)
        return p
    SplitPath(p, , &dir, &ext, &base)
    n := 2
    loop {
        cand := dir "\" base " (" n ")" (ext != "" ? "." ext : "")
        if !FileExist(cand)
            return cand
        n++
    }
}

; ==== DEEP SCAN (like TreeSize) ==============================================
; 1) measures the folder and every subfolder, 2) checks every file for junk,
; with progress = bytes checked / total. System folders are never touched.

global DeepBusy := false, DeepStop := false, DeepResults := []

; folders that are never scanned (Windows, programs, app data, system stuff)
; ONLY Windows' own system folders are skipped (plus NEXUS's own junk folder, which is listed separately)
global DeepBadNames := ["Windows", "Windows.old", "System Volume Information", "$Recycle.Bin", "Recovery"
    , "Boot", "EFI", "PerfLogs", "Config.Msi", "Documents and Settings", "$WinREAgent", "$Windows.~BT"
    , "$Windows.~WS", "$SysReset", "$GetCurrent", "$WINDOWS.~Q", "_Delete me"]

DeepExcluded(path, name) {
    static bad := 0
    if !bad {
        bad := Map()
        bad.CaseSense := "Off"
        for n in DeepBadNames
            bad[n] := 1
    }
    if bad.Has(name)
        return true
    return path = A_WinDir || InStr(path "\", A_WinDir "\") = 1
}

; Fast measuring with Windows' robocopy (list-only, nothing is copied).
; Returns true/false, or "" if robocopy didn't work (then the slow way is used).
DeepMeasureFast(root, st) {
    log := A_Temp "\nexus_measure.txt"
    try FileDelete(log)
    src := SubStr(root, -1) = "\" ? root "." : root
    xd := ""
    for n in DeepBadNames
        xd .= ' "' n '"'
    xd .= ' "' A_WinDir '"'
    cmd := 'robocopy.exe "' src '" "' A_Temp '\nexus_null" /L /S /XJ /XA:SO /BYTES /NFL /NDL /NJH /NC /NS /NP /R:0 /W:0 /MT:16 /UNILOG:"' log '" /XD' xd
    try Run(cmd, , "Hide", &pid)
    catch
        return ""
    t0 := A_TickCount
    while ProcessExist(pid) {
        if DeepStop {
            try ProcessClose(pid)
            return false
        }
        st.files := 0
        DeepProgress("measure-fast", st, root, (A_TickCount - t0) // 1000)
        Sleep(150)
    }
    try text := FileRead(log, "UTF-16")
    catch
        return ""
    nums := []
    for line in StrSplit(text, "`n", "`r")
        if RegExMatch(line, "^\s*[^\d\s][^:]*:\s+(\d+)\s+\d+\s+\d+\s+\d+\s+\d+\s+\d+\s*$", &m)
            nums.Push(Integer(m[1]))
    if nums.Length < 3
        return ""
    st.files := nums[2], st.total := nums[3]
    return true
}

; true for junctions and symlinks (not for OneDrive/cloud folders)
IsLinkDir(path) {
    fd := Buffer(592, 0)
    h := DllCall("FindFirstFileW", "WStr", path, "Ptr", fd, "Ptr")
    if h = -1
        return true
    tag := NumGet(fd, 36, "UInt")                ; dwReserved0 = reparse tag
    DllCall("FindClose", "Ptr", h)
    return tag = 0xA0000003 || tag = 0xA000000C
}

DirSize(p) {
    size := 0
    loop files p "\*", "FR"
        size += A_LoopFileSize
    return size
}

; why a file found by the deep scan looks like junk ("" = it's fine)
; why a file found by the deep scan looks like junk ("" = it's fine). Cheap checks first.
DeepReason(dir, name, ext, size, tm, depth) {
    if PartialExt.Has(ext)
        return DateDiff(A_Now, tm, "Hours") >= 24 ? "Unfinished download" : ""
    if size = 0
        return (depth = 0 || ExtMap.Has(ext)) ? "Empty file (0 bytes)" : ""
    if (ext = "exe" || ext = "msi") && (depth = 0 || SubStr(dir, -11) = "\Installers") {
        days := DateDiff(A_Now, tm, "Days")
        if days > 14
            return "Old installer (" days " days)"
        return ""
    }
    if (InStr(name, " (") || InStr(name, " - ")) && RegExMatch(name, "i)^(.*?)(?: \(\d+\)| - (?:Copy|Kopia)(?: \(\d+\))?)(\.[^.]+)?$", &m) {
        orig := dir "\" m[1] m[2]
        if FileExist(orig) && !InStr(FileExist(orig), "D") && FileGetSize(orig) = size
            return "Duplicate of " m[1] m[2]
    }
    if ext = "zip" || ext = "rar" || ext = "7z" {
        SplitPath(name, , , , &base)
        if DirExist(dir "\" base)
            return "Already extracted"
    }
    return ""
}

DeepAdd(path, size, reason, isDir) {
    if IniRead(INI, "JunkKeep", path, "") != ""
        return
    base := RTrim(DeepFolder, "\")
    rel := SubStr(path, 1, StrLen(base) + 1) = base "\" ? SubStr(path, StrLen(base) + 2) : path
    DeepResults.Push({name: rel, path: path, size: size, reason: reason, dir: isDir, deep: true})
}

; walks the tree without following links or entering hidden/system/excluded folders
DeepWalk(root, phase, st) {
    stack := [[root, 0]]
    while stack.Length {
        if DeepStop
            return false
        top := stack.Pop()
        dir := top[1], depth := top[2]
        subs := []
        loop files dir "\*", "FD" {
            attr := A_LoopFileAttrib
            if InStr(attr, "D") {
                ; skip folder shortcuts (junctions / symlinks) but DO enter cloud folders (OneDrive)
                if InStr(attr, "L") && IsLinkDir(A_LoopFileFullPath) {
                    st.skipped["links"] := 1
                    continue
                }
                if DeepExcluded(A_LoopFileFullPath, A_LoopFileName) {
                    if depth <= 2
                        st.skipped[A_LoopFileName] := 1
                    continue
                }
                if phase = "check" && RegExMatch(A_LoopFileName, "i)^scoped_dir") {
                    sz := DirSize(A_LoopFileFullPath)
                    st.done += sz
                    if DateDiff(A_Now, A_LoopFileTimeModified, "Hours") >= 24 {
                        DeepAdd(A_LoopFileFullPath, sz, "Leftover Chrome temp folder", true)
                        st.found++, st.foundBytes += sz
                    }
                    continue
                }
                subs.Push([A_LoopFileFullPath, depth + 1])
                continue
            }
            if InStr(attr, "S") || InStr(attr, "O")   ; skip Windows system files (pagefile...) and cloud-only files
                continue
            sz := A_LoopFileSize
            if phase = "measure" {
                st.total += sz, st.files++
            } else {
                st.done += sz, st.checked++
                why := DeepReason(dir, A_LoopFileName, A_LoopFileExt, sz, A_LoopFileTimeModified, depth)
                if why != "" {
                    DeepAdd(A_LoopFileFullPath, sz, why, false)
                    st.found++, st.foundBytes += sz
                }
            }
            if A_TickCount - st.ui > 120 {
                st.ui := A_TickCount
                DeepProgress(phase, st, dir)
                if DeepStop
                    return false
            }
        }
        loop subs.Length                      ; keep a natural order
            stack.Push(subs[subs.Length - A_Index + 1])
    }
    return true
}

DeepScanClick(*) {
    if DeepBusy
        return Toast("ALREADY SCANNING", "Press STOP to cancel", Clr.dim)
    if !DirExist(DeepFolder)
        return Toast("FOLDER NOT FOUND", DeepFolder, Clr.off)
    SplitPath(DeepFolder, &nm)
    if !RegExMatch(DeepFolder, "^[A-Za-z]:\\?$") && DeepExcluded(DeepFolder, nm)
        return Toast("NOT ALLOWED", "That is a Windows system folder - pick another", Clr.off)
    SetTimer(DeepScanRun, -10)
}

DeepPickFolder(*) {
    global DeepFolder
    f := DirSelect("*" DeepFolder, 0, "Folder or drive to deep scan (only Windows system folders are skipped)")
    if f = ""
        return
    DeepFolder := RegExMatch(f, "^[A-Za-z]:$") ? f "\" : f
    SaveSettings()
    DeepProgress("idle", {total: 0, files: 0, done: 0, checked: 0, found: 0, foundBytes: 0, skipped: Map()}, "")
}

DeepScanRun() {
    global DeepBusy, DeepStop, DeepResults
    DeepBusy := true, DeepStop := false
    DeepResults := []
    root := DeepFolder
    HubRefresh()                                ; list starts with what's already in _Delete me
    DeepLiveStart()
    SetTimer(DeepLiveTick, 200)                 ; live list: 5 refreshes per second while scanning
    st := {total: 0, files: 0, done: 0, checked: 0, found: 0, foundBytes: 0, ui: 0, skipped: Map()}
    ok := DeepMeasureFast(root, st)             ; robocopy: fast
    if ok = "" {                                ; fallback: measure the slow way
        st.total := 0, st.files := 0
        DeepProgress("measure", st, root)
        ok := DeepWalk(RTrim(root, "\"), "measure", st)
    }
    if ok {
        st.ui := 0
        DeepProgress("check", st, root)
        ok := DeepWalk(RTrim(root, "\"), "check", st)
    }
    DeepBusy := false
    SetTimer(DeepLiveTick, 0)
    DeepLiveTick()
    if ok {
        st.total := Max(st.total, st.done)
        DeepProgress("done", st, "")
        Toast("DEEP SCAN DONE", st.found " junk item" (st.found = 1 ? "" : "s") " · " FormatBytes(st.foundBytes) " can be freed", st.found ? Clr.warn : Clr.ok)
    } else
        DeepProgress("stopped", st, "")
    HubRefresh()
}

DeepStopClick(*) {
    global DeepStop
    if !DeepBusy
        return Toast("NOT SCANNING", "Press DEEP SCAN to start", Clr.dim)
    DeepStop := true
}

; ==== RENAMER ================================================================

global RenFolder := EnvGet("USERPROFILE") "\Pictures", RenPlanList := [], RenUndo := []

; Builds the rename plan. Tokens: {n} number, {name} old name, {date} file date, {folder} folder name
RenBuild(folder, filter, pattern, start, pad, byDate) {
    plan := []
    if !DirExist(folder)
        return plan
    lines := ""
    loop files folder "\" (filter = "" ? "*.*" : filter), "F"
        lines .= (byDate ? A_LoopFileTimeModified : StrLower(A_LoopFileName)) "`t" A_LoopFileName "`t" A_LoopFileTimeModified "`n"
    lines := Sort(RTrim(lines, "`n"))
    SplitPath(folder, &fname)
    n := start
    for line in StrSplit(lines, "`n") {
        if line = ""
            continue
        p := StrSplit(line, "`t")
        old := p[2]
        SplitPath(old, , , &ext, &base)
        nm := pattern
        nm := StrReplace(nm, "{n}", Format("{:0" pad "}", n))
        nm := StrReplace(nm, "{name}", base)
        nm := StrReplace(nm, "{date}", FormatTime(p[3], "yyyy-MM-dd"))
        nm := StrReplace(nm, "{folder}", fname)
        nm := Trim(nm) (ext != "" ? "." ext : "")
        bad := RegExMatch(nm, '[\\/:*?"<>|]') || Trim(nm, ". ") = ""
        plan.Push({old: old, new: nm, bad: bad})
        n++
    }
    return plan
}

RenApply(folder, plan) {
    global RenUndo
    todo := [], names := Map()
    names.CaseSense := "Off"
    for it in plan
        names[it.old] := 1
    for it in plan {
        if it.bad || it.old == it.new
            continue
        ; skip if the new name belongs to a file that isn't part of this batch
        if FileExist(folder "\" it.new) && !names.Has(it.new)
            continue
        todo.Push(it)
    }
    if !todo.Length
        return Toast("NOTHING TO RENAME", "Names are already like that (or clash)", Clr.dim)
    ; two passes so A->B and B->A can't collide
    for i, it in todo
        try FileMove(folder "\" it.old, folder "\__nx" i "__" it.old)
    done := []
    for i, it in todo {
        try {
            FileMove(folder "\__nx" i "__" it.old, folder "\" it.new)
            done.Push({old: it.old, new: it.new})
        } catch
            try FileMove(folder "\__nx" i "__" it.old, folder "\" it.old)
    }
    RenUndo := done
    Toast("RENAMED " done.Length " FILE" (done.Length = 1 ? "" : "S"), "Undo is available on the RENAMER page", Clr.ok)
}

RenUndoLast(folder) {
    global RenUndo
    if !RenUndo.Length
        return Toast("NOTHING TO UNDO", "", Clr.dim)
    for i, it in RenUndo
        try FileMove(folder "\" it.new, folder "\__nxu" i "__" it.new)
    n := 0
    for i, it in RenUndo {
        try {
            FileMove(folder "\__nxu" i "__" it.new, folder "\" it.old)
            n++
        }
    }
    RenUndo := []
    Toast("UNDONE", n " file" (n = 1 ? "" : "s") " got their old names back", Clr.pink)
}

; ==== CLEANER ================================================================

global CleanItems := []

CleanInit() {
    la := EnvGet("LOCALAPPDATA")
    CleanItems.Length := 0
    ; id, name, folder, file pattern, only files older than (hours)
    defs := [
        ["temp",    "Your temp files (older than 1 day)", A_Temp, "*", 24],
        ["scoped",  "scoped_dir folders (temp + Downloads)", "", "scoped_dir*", 0, true],
        ["wintemp", "Windows temp (older than 1 day)",    A_WinDir "\Temp", "*", 24],
        ["crash",   "Crash dumps",                        la "\CrashDumps", "*", 0],
        ["chrome",  "Chrome cache",                       la "\Google\Chrome\User Data\Default\Cache\Cache_Data", "*", 0],
        ["brave",   "Brave cache",                        la "\BraveSoftware\Brave-Browser\User Data\Default\Cache\Cache_Data", "*", 0],
        ["edge",    "Edge cache",                         la "\Microsoft\Edge\User Data\Default\Cache\Cache_Data", "*", 0],
        ["thumbs",  "Thumbnail cache",                    la "\Microsoft\Windows\Explorer", "thumbcache_*.db", 0],
        ["junk",    "NEXUS junk folder (_Delete me)",     "", "*", 0],
        ["recycle", "Recycle bin",                        "", "*", 0]
    ]
    for d in defs
        CleanItems.Push({id: d[1], name: d[2], path: d[3], pat: d[4], ageH: d[5], dirs: d.Length >= 6, sel: true, size: -1, count: 0, dirCount: 0})
}

CleanPath(it) => it.id = "junk" ? JunkFolder() : it.id = "scoped" ? ScopedRoots() : it.path

; every place Chrome leaves scoped_dir folders: temp + your downloads folders
ScopedRoots() {
    seen := Map(), out := ""
    seen.CaseSense := "Off"
    for p in [A_Temp, SortFolder, EnvGet("USERPROFILE") "\Downloads", A_Desktop] {
        if p != "" && DirExist(p) && !seen.Has(p) {
            seen[p] := 1
            out .= (out = "" ? "" : "|") p
        }
    }
    return out
}

RecycleBinInfo(&size, &count) {
    info := Buffer(24, 0)
    NumPut("UInt", 24, info)
    size := 0, count := 0
    if DllCall("shell32\SHQueryRecycleBinW", "Ptr", 0, "Ptr", info) = 0 {
        size := NumGet(info, 8, "Int64"), count := NumGet(info, 16, "Int64")
    }
}

global CleanBusy := false, CleanStop := false

; scans every item; calls CleanProgress(done, total, name, files) as it goes. Stops early on CleanStop.
CleanScan() {
    global CleanStop
    n := CleanItems.Length
    for i, it in CleanItems
        it.size := -1, it.count := 0
    for i, it in CleanItems {
        if CleanStop
            return false
        CleanProgress(i - 1, n, it.name, 0)
        it.size := 0
        if it.id = "recycle" {
            RecycleBinInfo(&sz, &ct)
            it.size := sz, it.count := ct
            continue
        }
        p := CleanPath(it)
        if it.dirs {                    ; whole folders matching the pattern (e.g. scoped_dir*)
            it.dirCount := 0
            for root in StrSplit(p, "|")
            loop files root "\" it.pat, "D" {
                it.dirCount++
                loop files A_LoopFileFullPath "\*", "FR" {
                    it.size += A_LoopFileSize, it.count++
                    if !Mod(it.count, 1500) {
                        CleanProgress(i - 1, n, it.name, it.count)
                        if CleanStop {
                            it.size := -1
                            return false
                        }
                    }
                }
            }
            if it.dirCount && it.size = 0
                it.size := 1            ; empty folders still count as something to clean
            continue
        }
        if p = "" || !DirExist(p)
            continue
        loop files p "\" it.pat, "FR" {
            if it.ageH && DateDiff(A_Now, A_LoopFileTimeModified, "Hours") < it.ageH
                continue
            it.size += A_LoopFileSize, it.count++
            if !Mod(it.count, 1500) {
                CleanProgress(i - 1, n, it.name, it.count)
                if CleanStop {
                    it.size := -1
                    return false
                }
            }
        }
    }
    CleanProgress(n, n, "", 0)
    return true
}

CleanRun(ask := true) {
    total := 0
    for it in CleanItems
        if it.sel && it.size > 0
            total += it.size
    if total = 0
        return Toast("NOTHING TO CLEAN", "Scan first, or nothing selected has files", Clr.dim)
    if ask && MsgBox("Permanently delete " FormatBytes(total) " of selected files?`n`nFiles that are in use are skipped.", "NEXUS CLEANER", "YesNo Icon!") != "Yes"
        return
    freed := 0
    for it in CleanItems {
        if !it.sel || it.size <= 0
            continue
        if it.id = "recycle" {
            DllCall("shell32\SHEmptyRecycleBinW", "Ptr", 0, "Ptr", 0, "UInt", 7)
            freed += it.size
            continue
        }
        p := CleanPath(it)
        if it.dirs {
            dirs := []
            for root in StrSplit(p, "|")
                loop files root "\" it.pat, "D"
                    dirs.Push(A_LoopFileFullPath)
            for dir in dirs {
                before := 0
                loop files dir "\*", "FR"
                    before += A_LoopFileSize
                try {
                    DirDelete(dir, true)
                    freed += before
                } catch {               ; something inside is in use: delete what we can
                    loop files dir "\*", "FR" {
                        sz := A_LoopFileSize
                        try {
                            FileDelete(A_LoopFileFullPath)
                            freed += sz
                        }
                    }
                }
            }
            continue
        }
        if !DirExist(p)
            continue
        loop files p "\" it.pat, "FR" {
            if it.ageH && DateDiff(A_Now, A_LoopFileTimeModified, "Hours") < it.ageH
                continue
            sz := A_LoopFileSize
            try {
                FileDelete(A_LoopFileFullPath)
                freed += sz
                if it.id = "junk"
                    IniDelete(INI, "Junk", A_LoopFileName)
            }
        }
        if it.pat = "*" {          ; remove folders that are now empty (deepest first)
            dirs := []
            loop files p "\*", "DR"
                dirs.Push(A_LoopFileFullPath)
            loop dirs.Length
                try DirDelete(dirs[dirs.Length - A_Index + 1])
        }
    }
    CleanScan()
    Toast("FREED " FormatBytes(freed), "Cleanup done", Clr.ok)
    HubRefresh()
}


; ==== TOAST ==================================================================

global ToastGui := ""

Toast(title, msg, accent := "") {
    global ToastWin, ToastAnim
    if accent = ""
        accent := Clr.cyan
    ToastHide()
    try {
        ToastWin := GxWindow(true)
        c := ToastDraw(title, msg, accent)
        MonitorGetWorkArea(MonitorGetPrimary(), &l, &t, &r, &b)
        ToastAnim := {g: ToastWin, c: c, x: r - c.w - 8, y: b - c.h - 8, t0: A_TickCount, hold: 2000, shown: false}
        ToastShowAnim()
    }
}

ToastHide() {
    global ToastWin, ToastAnim
    SetTimer(ToastShowAnim, 0)
    if ToastAnim
        GxEnd(ToastAnim.c)
    ToastAnim := ""
    if ToastWin
        try ToastWin.Destroy()
    ToastWin := ""
}

; ==== BOOT ===================================================================

BootLine(label, status) {
    s := "> " label " "
    while StrLen(s) < 34
        s .= "."
    return s " [ " status " ]"
}


; ==== SOUNDS =================================================================

global CLICKWAV := A_ScriptDir "\nexus_click.wav"

; quiet click (PlaySound is instant; doesn't interrupt the boot sound)
UiClick(*) {
    if ClickSounds && FileExist(CLICKWAV)
        DllCall("winmm\PlaySoundW", "Str", CLICKWAV, "Ptr", 0, "UInt", 0x20003)   ; ASYNC | NODEFAULT | FILENAME
}

RestartAsAdmin() {
    if A_IsAdmin
        return Toast("ALREADY ADMIN", "NEXUS is running as administrator", Clr.ok)
    if NxAdminViaTask()                 ; no Windows prompt when the admin task is set up
        ExitApp()
    try {
        Run('*RunAs "' A_AhkPath '" /restart "' A_ScriptFullPath '"')
        ExitApp()
    } catch
        Toast("CANCELLED", "Windows didn't allow admin", Clr.warn)
}

FlipAlwaysAdmin() {
    global AlwaysAdmin
    AlwaysAdmin := !AlwaysAdmin
    SaveSettings()
    HubRefresh()
    if AlwaysAdmin {
        if !A_IsAdmin
            RestartAsAdmin()            ; the admin copy sets up the task when it starts
        else if NxAdminTaskMake()
            Toast("ADMIN, NO PROMPT", "NEXUS now starts as admin without the Windows prompt", Clr.ok)
    } else
        NxAdminTaskDelete()
}

; ==== ADMIN WITHOUT THE PROMPT ================================================
; A scheduled task with "run with highest privileges" may start NEXUS as admin
; without the Windows (UAC) prompt. It has no trigger: NEXUS starts it itself.
; Making or deleting the task needs admin once; starting it doesn't.

global NX_TASK := "NEXUS (start as admin)"

NxAdminTask() {
    try {
        svc := ComObject("Schedule.Service"), svc.Connect()
        return svc.GetFolder("\").GetTask(NX_TASK)
    } catch {
        ; intentional: GetTask throws when the task doesn't exist (the normal case before setup).
        ; "" makes every caller fall back to the regular Windows admin prompt, which the user sees.
        return ""
    }
}

; true when the task exists and still points at this AutoHotkey + this script
NxAdminTaskOk(t := "") {
    if !IsObject(t) && !IsObject(t := NxAdminTask())
        return false
    try {
        act := t.Definition.Actions.Item(1)
        return act.Path = A_AhkPath && InStr(act.Arguments, A_ScriptFullPath) && FileExist(act.Path)
    } catch {
        ; intentional: an unreadable task counts as broken; the admin copy re-creates it on its next start
        return false
    }
}

NxAdminTaskMake() {
    if !A_IsAdmin
        return false
    try {
        svc := ComObject("Schedule.Service"), svc.Connect()
        td := svc.NewTask(0)
        td.RegistrationInfo.Description := "Starts NEXUS as administrator without the Windows prompt. Made by NEXUS; turn off 'Always start NEXUS as admin' to remove it."
        td.Principal.RunLevel := 1                  ; highest privileges
        td.Principal.LogonType := 3                 ; only while you're signed in, on your desktop
        td.Settings.ExecutionTimeLimit := "PT0S"    ; never stop NEXUS after a time limit
        td.Settings.MultipleInstances := 2          ; ignore a second start while one is running
        td.Settings.DisallowStartIfOnBatteries := false
        td.Settings.StopIfGoingOnBatteries := false
        td.Settings.Priority := 4                   ; normal priority (tasks default to below normal)
        act := td.Actions.Create(0)
        act.Path := A_AhkPath
        act.Arguments := '/restart "' A_ScriptFullPath '"'
        act.WorkingDirectory := A_ScriptDir
        svc.GetFolder("\").RegisterTaskDefinition(NX_TASK, td, 6, "", "", 3)   ; create or update
        return true
    } catch as e {
        Toast("ADMIN TASK FAILED", "Couldn't set up start-as-admin: " e.Message, Clr.off)
        return false
    }
}

NxAdminTaskDelete() {
    if !IsObject(NxAdminTask())
        return
    if A_IsAdmin {
        try {
            svc := ComObject("Schedule.Service"), svc.Connect()
            svc.GetFolder("\").DeleteTask(NX_TASK, 0)
        } catch as e
            Toast("ADMIN TASK NOT REMOVED", "Windows said: " e.Message, Clr.off)
    } else {
        try Run('*RunAs schtasks.exe /Delete /TN "' NX_TASK '" /F', , "Hide")
        catch
            Toast("ADMIN TASK STILL THERE", "Removing it needs admin once. Turn the option off again and press Yes.", Clr.warn)
    }
}

; starts the admin copy through the task; false if there's no working task
NxAdminViaTask() {
    t := NxAdminTask()
    if !NxAdminTaskOk(t)
        return false
    try {
        t.Run("")
        return true
    } catch {
        ; intentional: the caller then shows the regular Windows admin prompt instead
        return false
    }
}

; one-time: adds you to Windows' "Performance Log Users" group (SID S-1-5-32-559),
; which lets PresentMon read FPS without admin. Needs a sign-out afterwards.
AllowFpsNoAdmin() {
    if MsgBox("This adds your account to Windows' `"Performance Log Users`" group, so per-app FPS works without admin.`n`nWindows will ask for permission once. Sign out and back in afterwards.`n`nContinue?", "NEXUS", "YesNo Icon?") != "Yes"
        return
    ps := "Add-LocalGroupMember -SID 'S-1-5-32-559' -Member '" A_UserName "' -ErrorAction SilentlyContinue"
    try {
        RunWait('*RunAs powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "' ps '"', , "Hide")
        Toast("DONE", "Sign out and back in, then FPS works without admin", Clr.ok)
    } catch
        Toast("CANCELLED", "Windows didn't allow it", Clr.warn)
}

FlipCapEdit() {
    global CapEdit
    CapEdit := !CapEdit
    SaveSettings()
    HubRefresh()
}

; ==== HUB ====================================================================

global HubW := 900, HubH := 640
global HubReady := false
global Hub := "", HubShown := false, HubHidTip := false, CurPage := ""
global Pages := Map(), Nav := Map(), UI := Map(), Toggles := [], HoverBtns := Map(), HoverHwnd := 0
global BuildPage := "", NavOrder := []

Font(size, color, face := "Segoe UI", style := "") => Hub.SetFont("s" Round(size * HubScale) " c" color " norm " style, face)

; ---- hub size: every x/y/w/h in the hub is multiplied by HubScale
global HubScale := 1

ComputeHubScale() {
    global HubScale
    MonitorGetWorkArea(MonitorGetPrimary(), &l, &tp, &r, &b)
    dpi := A_ScreenDPI / 96
    fit := Min((r - l) / (HubW * dpi), (b - tp) / (HubH * dpi)) * 0.96
    want := UiSize = "Auto" ? 1.35 : UiSize / 100
    HubScale := Round(Max(0.8, Min(want, fit)), 3)
}

SO(opts) {
    if HubScale = 1
        return opts
    out := "", pos := 1
    while p := RegExMatch(opts, "(?<![\w+-])([xywh])(\d+)", &m, pos) {
        out .= SubStr(opts, pos, p - pos) m[1] Round(m[2] * HubScale)
        pos := p + m.Len
    }
    return out SubStr(opts, pos)
}

SC(n) => Round(n * HubScale)

HubAdd(type, opts, text := "") => Hub.Add(type, SO(opts), text)

ModCol(lv, col, opt) {
    if IsNumber(opt)
        return lv.ModifyCol(col, SC(opt))
    p := StrSplit(opt, " ", , 2)
    return lv.ModifyCol(col, SC(p[1]) (p.Length > 1 ? " " p[2] : ""))
}

; add a control that belongs to the page currently being built
HAdd(type, opts, text := "") {
    c := Hub.Add(type, SO(opts) " Hidden", text)
    Pages[BuildPage].Push(c)
    return c
}

Btn(opts, label, fn, accent := "") {
    Font(9, accent = "" ? Clr.cyan : accent, "Bahnschrift", "bold")
    b := HAdd("Text", opts " 0x200 Center Background" Clr.panel2, label)
    b.OnEvent("Click", UiClick)
    b.OnEvent("Click", fn)
    HoverBtns[b.Hwnd] := {ctl: b, bg: Clr.panel2}
    return b
}

MakeToggle(opts, getFn, flipFn) {
    Font(10, Clr.ok, "Segoe UI", "bold")
    c := HAdd("Text", opts " 0x200 Center Background" Clr.panel2, "")
    c.OnEvent("Click", UiClick)
    c.OnEvent("Click", (*) => flipFn())
    HoverBtns[c.Hwnd] := {ctl: c, bg: Clr.panel2}
    Toggles.Push({ctl: c, get: getFn})
    return c
}

Header(title, sub) {
    Font(22, Clr.text, "Bahnschrift", "bold")
    HAdd("Text", "x230 y58 w640 h38", title)
    Font(9, Clr.dim)
    HAdd("Text", "x230 y98 w640 h18", sub)
    HAdd("Text", "x230 y124 w70 h2 Background" Clr.cyan)
    HAdd("Text", "x300 y125 w570 h1 Background" Clr.line)
}

Section(y, label) {
    Font(8, Clr.cyan, "Consolas", "bold")
    HAdd("Text", "x230 y" y " w640 h16", "//  " label)
}

HRow(y, label) {
    wide := StrLen(label) > 22          ; long labels take the whole row (no info text)
    Font(11, Clr.text, "Bahnschrift")
    HAdd("Text", "x230 y" (y + 7) " w" (wide ? 490 : 220) " h22", label)
    Font(9, Clr.dim)
    return HAdd("Text", wide ? "x720 y" (y + 9) " w1 h1" : "x450 y" (y + 9) " w270 h20", "")
}

HLabel(x, y, w, text) {
    Font(8, Clr.cyan, "Consolas", "bold")
    return HAdd("Text", "x" x " y" y " w" w " h14", text)
}

Field(x, y, w, h := 28, extra := "") {
    Font(11, Clr.text, "Consolas")
    e := HAdd("Edit", "x" x " y" y " w" w " h" h " -E0x200 Background" Clr.panel2 " " extra)
    HAdd("Text", "x" x " y" (y + h) " w" w " h2 Background" Clr.cyan)
    return e
}

DarkLV(lv) {
    try DllCall("uxtheme\SetWindowTheme", "Ptr", lv.Hwnd, "Str", "DarkMode_Explorer", "Ptr", 0)
    try {
        hdr := SendMessage(0x101F, 0, 0, lv.Hwnd)   ; LVM_GETHEADER
        DllCall("uxtheme\SetWindowTheme", "Ptr", hdr, "Str", "DarkMode_ItemsView", "Ptr", 0)
    }
}

DarkDDL(d) {
    try DllCall("uxtheme\SetWindowTheme", "Ptr", d.Hwnd, "Str", "DarkMode_CFD", "Ptr", 0)
}

MakeLV(opts, cols) {
    Font(10, Clr.text)
    lv := HAdd("ListView", opts " -E0x200 +LV0x10000 NoSortHdr Background" Clr.panel " c" Clr.text, cols)
    DarkLV(lv)
    return lv
}

BuildHub() {
    global Hub, BuildPage, HubReady
    Hub := Gui("-Caption +OwnDialogs", "NEXUS")
    Hub.BackColor := Clr.bg
    Hub.MarginX := 0, Hub.MarginY := 0
    Hub.OnEvent("Escape", (*) => HideHub())

    ; frame
    HubAdd("Text", "x0 y0 w900 h2 Background" Clr.cyan)
    HubAdd("Text", "x0 y2 w1 h638 Background" Clr.line)
    HubAdd("Text", "x899 y2 w1 h638 Background" Clr.line)
    HubAdd("Text", "x1 y639 w898 h1 Background" Clr.line)

    ; title bar
    HubAdd("Text", "x22 y17 w10 h14 Background" Clr.cyan)
    HubAdd("Text", "x34 y17 w4 h14 Background" Clr.pink)
    Font(18, Clr.cyan, "Bahnschrift", "bold")
    HubAdd("Text", "x46 y8 w100 h32", "NEXUS")
    Font(8, Clr.dim, "Consolas")
    HubAdd("Text", "x150 y22 w300 h14", "// CONTROL HUB  v" VERSION)
    Font(11, Clr.dim)
    mn := HubAdd("Text", "x762 y6 w42 h34 0x200 Center Background" Clr.bg, "—")
    mn.OnEvent("Click", (*) => Hub.Minimize())
    cl := HubAdd("Text", "x806 y6 w42 h34 0x200 Center Background" Clr.bg, "✕")
    cl.OnEvent("Click", (*) => HideHub())
    Font(12, Clr.off, "Segoe UI", "bold")
    qt := HubAdd("Text", "x850 y6 w42 h34 0x200 Center Background" Clr.bg, "✕")
    qt.OnEvent("Click", (*) => ExitApp())          ; red X = quit NEXUS completely
    HoverBtns[qt.Hwnd] := {ctl: qt, bg: Clr.bg}
    HoverBtns[mn.Hwnd] := {ctl: mn, bg: Clr.bg}
    HoverBtns[cl.Hwnd] := {ctl: cl, bg: Clr.bg}
    HubAdd("Text", "x1 y46 w898 h1 Background" Clr.line)

    ; sidebar
    navs := [["dashboard", "DASHBOARD"], ["launch", "LAUNCHER"], ["keybinds", "KEYBINDS"], ["snippets", "SNIPPETS"]
        , ["colors", "COLOR PICKER"], ["capture", "SCREENSHOTS"], ["gallery", "GALLERY"], ["overlay", "OVERLAY"]
        , ["windows", "WINDOWS"], ["afk", "ANTI-AFK"], ["sessions", "SESSIONS"], ["lock", "LOCK (GHOST)"]
        , ["wheel", "STEERING WHEEL"], ["sorter", "AUTO-SORTER"], ["renamer", "RENAMER"], ["cleaner", "CLEANER"], ["themes", "THEMES"]]
    HubAdd("Text", "x1 y47 w200 h7 Background" Clr.panel)
    for i, n in navs {
        y := 54 + (i - 1) * 30
        ind := HubAdd("Text", "x1 y" y " w3 h30 Background" Clr.panel)
        Font(9, Clr.dim, "Bahnschrift")
        lbl := HubAdd("Text", "x4 y" y " w197 h30 0x200 Background" Clr.panel, "    " Format("{:02}", i) "    " n[2])
        lbl.OnEvent("Click", UiClick)
        lbl.OnEvent("Click", ShowPage.Bind(n[1]))
        Nav[n[1]] := {ind: ind, lbl: lbl}
        NavOrder.Push(n[1])
        Pages[n[1]] := []
    }
    HubAdd("Text", "x1 y" (54 + navs.Length * 30) " w200 h" (584 - 54 - navs.Length * 30) " Background" Clr.panel)
    Font(9, Clr.ok, "Segoe UI", "bold")
    UI["status"] := HubAdd("Text", "x1 y584 w200 h26 0x200 Background" Clr.panel, "     ●  ONLINE")
    Font(8, Clr.dim, "Consolas")
    HubAdd("Text", "x1 y610 w200 h29 0x200 Background" Clr.panel, "      SYS.NEXUS // " ThemeName)
    HubAdd("Text", "x201 y47 w1 h592 Background" Clr.line)

    PageDashboard()
    PageLauncher()
    PageKeybinds()
    PageSnippets()
    PageColors()
    PageCapture()
    PageGallery()
    PageOverlay()
    PageWindows()
    PageAfk()
    PageSessions()
    PageLock()
    PageWheel()
    PageSorter()
    PageRenamer()
    PageCleaner()
    PageThemes()

    OnMessage(0x200, OnHubMouseMove)
    OnMessage(0x201, OnHubLButton)
    OnMessage(0x20A, OnPinWheel)
    OnMessage(0x0F, SnipOnPaint)
    OnMessage(0x14, SnipOnErase)
    OnMessage(0x20, SnipOnCursor)
    OnMessage(0x201, SnipOnDown)
    OnMessage(0x204, SnipOnRDown)
    Hub.OnEvent("ContextMenu", OnGalleryContext)
    HubReady := true
    last := IniRead(INI, "Hub", "Page", "dashboard")
    ShowPage(Pages.Has(last) ? last : "dashboard")
}

; ---------- DASHBOARD ----------
PageDashboard() {
    global BuildPage := "dashboard"
    Header("DASHBOARD", "System status and quick actions")
    Section(138, "MASTER SWITCH")
    Font(24, Clr.ok, "Bahnschrift", "bold")
    UI["masterState"] := HAdd("Text", "x230 y156 w400 h40", "ONLINE")
    MakeToggle("x730 y160 w140 h36", () => Master, ToggleMaster)
    Font(9, Clr.dim)
    UI["masterHint"] := HAdd("Text", "x230 y198 w640 h18", "")
    Section(228, "MODULES")
    rows := [["dSnip", "Snippets", () => SnippetsOn, FlipSnippets]
        , ["dOv", "Gaming overlay", () => OvOn, ToggleOverlay]
        , ["dSort", "Auto-sorter", () => SortOn, ToggleSorter]
        , ["dCap", "Save screenshots", () => CapSave, FlipCapSave]
        , ["dAfk", "Anti-AFK", () => AfkOn, ToggleAfk]
        , ["dSess", "Session log", () => SessOn, FlipSess]]
    for i, r in rows {
        y := 244 + (i - 1) * 38
        UI[r[1]] := HRow(y, r[2])
        MakeToggle("x730 y" (y + 3) " w140 h30", r[3], r[4])
    }
    Section(484, "QUICK ACTIONS")
    Btn("x230 y504 w152 h40", "PICK COLOR", (*) => SetTimer(ColorPickStart, -200))
    Btn("x390 y504 w152 h40", "CAPTURE AREA", (*) => (HideHub(), SetTimer(ShotRegion, -250)))
    Btn("x550 y504 w152 h40", "READ TEXT", (*) => (HideHub(), SetTimer(OcrRegion, -250)), Clr.pink)
    Btn("x710 y504 w160 h40", "LOCK APP", (*) => GhostToggle(), Clr.off)
    Btn("x230 y552 w152 h40", "PIN AREA", (*) => (HideHub(), SetTimer(PinRegion, -250)))
    Btn("x390 y552 w152 h40", "SORT NOW", (*) => SortNow(true), Clr.pink)
    Btn("x550 y552 w152 h40", "OPEN SHOTS", (*) => OpenFolder(CapFolder))
    Btn("x710 y552 w160 h40", "CLEANER", (*) => ShowPage("cleaner"))
    Font(8, Clr.dim, "Consolas")
    UI["footer"] := HAdd("Text", "x230 y608 w640 h16", "")
}

; ---------- LAUNCHER ----------
PageLauncher() {
    global BuildPage := "launch"
    Header("LAUNCHER", "Every action as a button. Click instead of using the keybind.")
    UI["launchKeys"] := Map()
    i := 0
    static skip := Map("hub", 1, "shot_region", 1, "shot_full", 1, "shot_window", 1, "ocr", 1
        , "ontop", 1, "trans_up", 1, "trans_down", 1, "lock", 1, "wheel_mode", 1, "wheel_up", 1, "wheel_down", 1, "wheel_reset", 1
        , "drag_move", 1)
    for a in Actions {
        if skip.Has(a.id)
            continue
        col := Mod(i, 3), row := i // 3
        x := 230 + col * 217, y := 140 + row * 70
        if RegExMatch(a.id, "^(shot_|pin|ocr)")
            accent := Clr.cyan
        else if RegExMatch(a.id, "^(lock|unlock|ontop|trans_)")
            accent := Clr.pink
        else if a.id = "master"
            accent := Clr.ok
        else
            accent := Clr.text
        Btn("x" x " y" y " w206 h42", StrUpper(a.name), RunAction.Bind(a), accent)
        Font(8, Clr.dim, "Segoe UI", "bold")
        UI["launchKeys"][a.id] := HAdd("Text", "x" x " y" (y + 45) " w206 h16 Center", "")
        i++
    }
    Font(8, Clr.dim)
    HAdd("Text", "x230 y" (140 + Ceil(i / 3) * 70 + 4) " w640 h30", "Green = on.  Pin and color hide the hub first. Screenshot / text / window tools stay on their keybinds.")
}

; indicator under each launcher button: [text, color]
LaunchState(id) {
    a := ActionById(id)
    key := a.key = "" ? "no key" : PrettyKey(a.key) (a.on ? "" : " (key off)")
    switch id {
        case "master":
            return [(Master ? "●  ON" : "○  OFF") "   ·   " key, Master ? Clr.ok : Clr.off]
        case "wheel":
            return [(WhOn ? "●  ON" : "○  OFF") "   ·   " key, WhOn ? Clr.ok : Clr.off]
        case "overlay":
            return [(OvOn ? "●  ON" : "○  OFF") "   ·   " key, OvOn ? Clr.ok : Clr.off]
        case "afk":
            return [(AfkOn ? "●  ON" : "○  OFF") "   ·   " key, AfkOn ? Clr.ok : Clr.off]
        case "sort":
            return [(SortOn ? "●  AUTO-SORT ON" : "○  AUTO-SORT OFF") "   ·   " key, SortOn ? Clr.ok : Clr.off]
        case "pin":
            return [(Pins.Count ? "●  " Pins.Count " OPEN" : "○  NONE OPEN") "   ·   " key, Pins.Count ? Clr.ok : Clr.dim]
        case "unlock":
            return [(Ghosts.Count ? "●  " Ghosts.Count " LOCKED" : "○  NOTHING LOCKED") "   ·   " key, Ghosts.Count ? Clr.ok : Clr.dim]
        case "trans_reset":
            return [(TransSet.Count ? "●  " TransSet.Count " SEE-THROUGH" : "○  ALL SOLID") "   ·   " key, TransSet.Count ? Clr.ok : Clr.dim]
        case "color":
            return [(Picking ? "●  PICKING" : "○  READY") "   ·   " key, Picking ? Clr.ok : Clr.dim]
        case "bin_empty":
            b := BinInfo()
            return [(b[1] ? "●  " b[1] " ITEMS · " BinSizeTxt(b[2]) : "○  EMPTY") "   ·   " key, b[1] ? Clr.warn : Clr.dim]
    }
    return [key, Clr.dim]
}

; runs an action from a button
RunAction(a, *) {
    static hideFirst := Map("shot_region", 1, "shot_full", 1, "shot_window", 1, "shot_scroll", 1, "pin", 1, "ocr", 1, "color", 1
        , "ontop", 1, "trans_up", 1, "trans_down", 1, "trans_reset", 1, "lock", 1)
    if hideFirst.Has(a.id) {
        Hub.Hide()
        fn := RegExMatch(a.id, "^trans_") ? TransButton.Bind(a.id) : a.fn
        SetTimer(fn, -300)
    } else {
        fn := a.fn
        fn()
    }
}

; see-through buttons act on the window you were in (not under the mouse)
TransButton(id) {
    hwnd := WinExist("A")
    if !hwnd
        return
    if id = "trans_reset"
        TransReset(hwnd)
    else
        TransStep(id = "trans_up" ? 1 : -1, hwnd)
}

; ---------- KEYBINDS ----------
PageKeybinds() {
    global BuildPage := "keybinds"
    Header("KEYBINDS", "Select an action, then rebind, clear or switch it off. Double-click = rebind.")
    lv := MakeLV("x230 y140 w640 h372 -Multi", ["ACTION", "KEY", "STATUS"])
    ModCol(lv, 1, 300), ModCol(lv, 2, 210), ModCol(lv, 3, 106)
    lv.OnEvent("DoubleClick", (*) => RebindSelected())
    UI["keysLV"] := lv
    Font(11, Clr.pink, "Bahnschrift", "bold")
    UI["keyPrompt"] := HAdd("Text", "x230 y518 w640 h22", "")
    Btn("x230 y544 w152 h38", "REBIND", (*) => RebindSelected())
    Btn("x390 y544 w152 h38", "CLEAR KEY", (*) => ClearSelected(), Clr.warn)
    Btn("x550 y544 w152 h38", "ON / OFF", (*) => FlipSelected(), Clr.pink)
    Btn("x710 y544 w160 h38", "RESET DEFAULT", (*) => DefaultSelected())
    Font(8, Clr.dim)
    HAdd("Text", "x230 y592 w640 h32", "Keyboard keys and combos (Ctrl / Alt / Shift / Win + key). Esc cancels. Mouse-wheel keys can be cleared or reset to default here.`nThe master switch turns every keybind and snippet off at once and always stays active itself.")
}

; ---------- SNIPPETS ----------
PageSnippets() {
    global BuildPage := "snippets"
    Header("SNIPPETS", "Type a trigger anywhere and it instantly turns into the text.")
    Font(9, Clr.dim)
    UI["snipHideInfo"] := HAdd("Text", "x230 y146 w490 h18", "")
    UI["snipHideBtn"] := Btn("x730 y138 w140 h30", "", (*) => FlipSnipHide(), Clr.warn)
    lv := MakeLV("x230 y176 w640 h194 -Multi", ["STATUS", "TRIGGER", "TEXT"])
    ModCol(lv, 1, 90), ModCol(lv, 2, 150), ModCol(lv, 3, 376)
    lv.OnEvent("ItemSelect", SnipSelected)
    UI["snipLV"] := lv
    HLabel(230, 384, 160, "TRIGGER")
    HLabel(400, 384, 200, "TEXT")
    UI["snipTrig"] := Field(230, 402, 160)
    Font(10, Clr.text, "Consolas")
    UI["snipText"] := HAdd("Edit", "x400 y402 w470 h70 -E0x200 Multi WantReturn Background" Clr.panel2)
    HAdd("Text", "x400 y472 w470 h2 Background" Clr.cyan)
    try DllCall("uxtheme\SetWindowTheme", "Ptr", UI["snipText"].Hwnd, "Str", "DarkMode_Explorer", "Ptr", 0)
    Btn("x230 y490 w152 h40", "SAVE", (*) => SnipSave())
    Btn("x390 y490 w152 h40", "DELETE", (*) => SnipDelete(), Clr.off)
    Btn("x550 y490 w152 h40", "ON / OFF", (*) => SnipFlip(), Clr.pink)
    Btn("x710 y490 w160 h40", "NEW / CLEAR", (*) => (UI["snipTrig"].Value := "", UI["snipText"].Value := "", UI["snipTrig"].Focus()))
    Font(8, Clr.dim)
    HAdd("Text", "x230 y546 w640 h60", "SAVE adds a new snippet, or updates it if the trigger already exists.`nStart triggers with `; (like `;mail) so they never fire by accident while typing normal words.`nThe whole module can be switched off on the dashboard.")
}

; ---------- COLORS ----------
PageColors() {
    global BuildPage := "colors"
    Header("COLOR PICKER", "Hover anything on screen with a 10x zoom lens, click to copy the color.")
    Section(138, "PICK")
    Btn("x230 y158 w200 h42", "PICK A COLOR", (*) => SetTimer(ColorPickStart, -200))
    UI["fmtBtn"] := Btn("x440 y158 w200 h42", "FORMAT: HEX", (*) => FlipColorFmt(), Clr.pink)
    Font(9, Clr.dim)
    UI["colorHint"] := HAdd("Text", "x652 y164 w220 h36", "")
    Section(216, "HISTORY  —  CLICK A SWATCH TO COPY")
    UI["sw"] := [], UI["swl"] := []
    loop 16 {
        i := A_Index - 1
        x := 230 + Mod(i, 8) * 80
        y := 238 + (i // 8) * 82
        s := HAdd("Text", "x" x " y" y " w72 h50 Background" Clr.panel2, "")
        s.OnEvent("Click", UiClick)
        s.OnEvent("Click", CopySwatch.Bind(A_Index))
        Font(8, Clr.dim, "Consolas")
        l := HAdd("Text", "x" x " y" (y + 54) " w72 h14 Center", "")
        UI["sw"].Push(s), UI["swl"].Push(l)
    }
    Btn("x230 y412 w200 h38", "CLEAR HISTORY", (*) => (ColorHist.Length := 0, SaveSettings(), HubRefresh()), Clr.off)
}

; ---------- SCREENSHOTS ----------
PageCapture() {
    global BuildPage := "capture"
    Header("SCREENSHOTS", "Instant capture to your clipboard, floating pins, and copying text off the screen.")
    Section(138, "KEYS")
    Font(10, Clr.text, "Consolas")
    UI["capKeys"] := HAdd("Text", "x230 y158 w640 h88", "")
    Section(252, "SAVING")
    UI["capInfo"] := HRow(268, "Save PNG files too")
    MakeToggle("x730 y270 w140 h32", () => CapSave, FlipCapSave)
    Font(9, Clr.cyan, "Consolas")
    UI["capFolder"] := HAdd("Text", "x230 y310 w640 h18", "")
    Btn("x230 y332 w152 h36", "CHANGE FOLDER", (*) => PickFolder("cap"))
    Btn("x390 y332 w152 h36", "OPEN FOLDER", (*) => OpenFolder(CapFolder))
    Btn("x550 y332 w180 h36", "SHOW LAST SHOT", (*) => ShowLastShot(), Clr.pink)
    HRow(372, "PrtSc opens the snip editor")
    MakeToggle("x730 y374 w140 h30", () => CapEdit, FlipCapEdit)
    Font(8, Clr.dim)
    HAdd("Text", "x230 y404 w480 h16", "Freezes + dims the screen. Brush, marker, eraser, box, arrow. Enter = copy · Esc = cancel · right-click = whole screen")
    Section(428, "PINNED SCREENSHOTS")
    Font(9, Clr.text)
    UI["pinInfo"] := HAdd("Text", "x230 y446 w480 h36", "")
    Btn("x730 y446 w140 h32", "CLOSE ALL PINS", (*) => CloseAllPins(), Clr.off)
    Section(492, "TURN OFF WINDOWS' OWN PRINT SCREEN")
    Font(8, Clr.text)
    HAdd("Text", "x230 y510 w640 h120",
        "1.  Windows 11:  Settings → Accessibility → Keyboard → turn OFF `"Use the Print screen key to open screen capture`".`n"
      . "     Windows 10:  Settings → Ease of Access → Keyboard → turn OFF `"Use the PrtScn button to open screen snipping`".`n"
      . "2.  OneDrive:  OneDrive settings → Sync and backup → turn OFF `"Save screenshots I capture to OneDrive`".`n"
      . "3.  Close other screenshot apps that grab the key (Lightshot, ShareX, Snagit, Greenshot...).`n`n"
      . "NEXUS already blocks the key from reaching Windows. Turning these off stops anything from doubling up.")
}

; ---------- GALLERY ----------
; Screenshot browser: thumbnails, big preview, right-click menu.

global GalFiles := [], GalPage := 1, GalFilter := "all", GalSel := 0, GalDimCache := Map(), GalPrev := ""
global GalCols := 4, GalRows := 3, GalCellW := 152, GalCellH := 86

PageGallery() {
    global BuildPage := "gallery"
    Header("GALLERY", "Your screenshots. Click = select, double-click = big preview, right-click = menu.")
    UI["galTabs"] := Map()
    for t in [["all", "ALL", 230], ["today", "TODAY", 322], ["fav", "FAVORITES", 414]]
        UI["galTabs"][t[1]] := Btn("x" t[3] " y136 w86 h30", t[2], GallerySetFilter.Bind(t[1]), Clr.dim)
    Btn("x640 y136 w110 h30", "REFRESH", (*) => GalleryLoad())
    Btn("x756 y136 w114 h30", "OPEN FOLDER", (*) => OpenFolder(CapFolder))
    UI["galPics"] := [], UI["galCaps"] := [], UI["galLoaded"] := []
    loop GalCols * GalRows {
        i := A_Index - 1
        x := 230 + Mod(i, GalCols) * (GalCellW + 11)
        y := 178 + (i // GalCols) * (GalCellH + 26)
        p := HAdd("Picture", "x" x " y" y " w" GalCellW " h" GalCellH " 0x100", "")
        p.OnEvent("Click", GalleryClick.Bind(A_Index))
        p.OnEvent("DoubleClick", GalleryDouble.Bind(A_Index))
        Font(8, Clr.dim, "Consolas")
        c := HAdd("Text", "x" x " y" (y + GalCellH + 3) " w" GalCellW " h14 Center", "")
        UI["galPics"].Push(p), UI["galCaps"].Push(c), UI["galLoaded"].Push("")
    }
    Btn("x230 y518 w110 h30", "◀  PREV", (*) => GalleryPage(-1))
    Font(10, Clr.text, "Bahnschrift")
    UI["galPageLbl"] := HAdd("Text", "x350 y524 w170 h20 Center", "")
    Btn("x530 y518 w110 h30", "NEXT  ▶", (*) => GalleryPage(1))
    Font(9, Clr.cyan, "Consolas")
    UI["galInfo"] := HAdd("Text", "x230 y560 w640 h40", "")
}

GalleryLoad(*) {
    global GalFiles, GalSel
    GalFiles := []
    if !DirExist(CapFolder)
        return GalleryRender()
    lines := ""
    loop files CapFolder "\*.*", "F" {
        if RegExMatch(A_LoopFileExt, "i)^(png|jpg|jpeg|bmp|gif)$")
            lines .= A_LoopFileTimeModified "`t" A_LoopFileFullPath "`n"
    }
    today := FormatTime(, "yyyyMMdd")
    for line in StrSplit(Sort(RTrim(lines, "`n"), "R"), "`n") {
        if line = ""
            continue
        p := StrSplit(line, "`t", , 2)
        if GalFilter = "today" && SubStr(p[1], 1, 8) != today
            continue
        if GalFilter = "fav" && !GalIsFav(p[2])
            continue
        GalFiles.Push({path: p[2], time: p[1]})
    }
    GalSel := 0
    GalleryRender()
}

GalleryRender() {
    global GalPage
    if !HubReady
        return
    per := GalCols * GalRows
    npages := Max(1, Ceil(GalFiles.Length / per))
    GalPage := Max(1, Min(GalPage, npages))
    for v, b in UI["galTabs"]
        b.SetFont("c" (v = GalFilter ? Clr.cyan : Clr.dim))
    vis := CurPage = "gallery"
    loop per {
        n := (GalPage - 1) * per + A_Index
        pic := UI["galPics"][A_Index], cap := UI["galCaps"][A_Index]
        i := A_Index - 1
        cx := 230 + Mod(i, GalCols) * (GalCellW + 11), cy := 178 + (i // GalCols) * (GalCellH + 26)
        if n > GalFiles.Length {
            pic.Visible := false
            UI["galLoaded"][A_Index] := ""
            cap.Text := ""
            continue
        }
        f := GalFiles[n]
        d := GalDims(f.path)
        ; fit inside the cell, keep the shape
        fit := Min(GalCellW / d[1], GalCellH / d[2])
        w := Max(8, Round(d[1] * fit)), h := Max(8, Round(d[2] * fit))
        if UI["galLoaded"][A_Index] != f.path {
            try pic.Value := "*w" SC(w) " *h" SC(h) " " f.path
            pic.Move(SC(cx + (GalCellW - w) // 2), SC(cy + (GalCellH - h) // 2), SC(w), SC(h))
            UI["galLoaded"][A_Index] := f.path
        }
        pic.Visible := vis
        SplitPath(f.path, &fname)
        cap.Text := (GalIsFav(f.path) ? "★ " : "") (n = GalSel ? "▶ " : "") FormatTime(f.time, "d MMM  HH:mm")
        cap.SetFont("c" (n = GalSel ? Clr.cyan : Clr.dim))
    }
    UI["galPageLbl"].Text := GalFiles.Length ? "PAGE " GalPage " / " npages "   ·   " GalFiles.Length " shots" : "No screenshots here yet"
    GalleryInfo()
}

GalleryInfo() {
    if !GalSel || GalSel > GalFiles.Length {
        UI["galInfo"].Text := "Tip: right-click a picture for copy, pin, rename, favorite, delete..."
        return
    }
    f := GalFiles[GalSel], d := GalDims(f.path)
    SplitPath(f.path, &fname)
    UI["galInfo"].Text := fname "`n" d[1] " × " d[2] "   ·   " FormatBytes(FileGetSize(f.path)) "   ·   " FormatTime(f.time, "yyyy-MM-dd HH:mm")
}

GalDims(path) {
    if GalDimCache.Has(path)
        return GalDimCache[path]
    GdipStart()
    w := 16, h := 9, pImg := 0
    if DllCall("gdiplus\GdipCreateBitmapFromFile", "WStr", path, "Ptr*", &pImg) = 0 && pImg {
        DllCall("gdiplus\GdipGetImageWidth", "Ptr", pImg, "UInt*", &w)
        DllCall("gdiplus\GdipGetImageHeight", "Ptr", pImg, "UInt*", &h)
        DllCall("gdiplus\GdipDisposeImage", "Ptr", pImg)
    }
    GalDimCache[path] := [Max(1, w), Max(1, h)]
    return GalDimCache[path]
}

GalIsFav(path) {
    SplitPath(path, &fname)
    return IniRead(INI, "Favorites", fname, "") != ""
}

GallerySetFilter(f, *) {
    global GalFilter, GalPage
    GalFilter := f, GalPage := 1
    GalleryLoad()
}

GalleryPage(step) {
    global GalPage
    GalPage += step
    GalleryRender()
}

GalleryClick(slot, *) {
    global GalSel
    GalSel := (GalPage - 1) * GalCols * GalRows + slot
    GalleryRender()
}

GalleryDouble(slot, *) {
    GalleryClick(slot)
    GalleryPreview(GalSel)
}

; right-click on a thumbnail (or the preview) -> menu
GalleryMenu(n) {
    global GalSel
    if !n || n > GalFiles.Length
        return
    GalSel := n
    GalleryRender()
    f := GalFiles[n]
    m := Menu()
    m.Add("Open big preview", (*) => GalleryPreview(n))
    m.Add("Copy image", (*) => GalCopyImage(f.path))
    m.Add("Copy file path", (*) => (A_Clipboard := f.path, Toast("PATH COPIED", f.path, Clr.cyan)))
    m.Add()
    m.Add("Pin on screen", (*) => GalPin(f.path))
    m.Add(GalIsFav(f.path) ? "Remove from favorites" : "Add to favorites", (*) => GalFav(f.path))
    m.Add("Rename...", (*) => GalRename(f.path))
    m.Add()
    m.Add("Show in folder", (*) => Run('explorer.exe /select,"' f.path '"'))
    m.Add("Open in default app", (*) => Run('"' f.path '"'))
    m.Add()
    m.Add("Delete (recycle bin)", (*) => GalDelete(f.path))
    m.Show()
}

OnGalleryContext(GuiObj, ctl, item, isRight, x, y) {
    if !IsObject(ctl)
        return
    for i, p in UI["galPics"]
        if p = ctl
            return GalleryMenu((GalPage - 1) * GalCols * GalRows + i)
}

GalLoadBitmap(path, &w, &h) {
    hbm := LoadPicture(path)
    bm := Buffer(A_PtrSize = 8 ? 32 : 24, 0)
    DllCall("gdi32\GetObjectW", "Ptr", hbm, "Int", bm.Size, "Ptr", bm)
    w := NumGet(bm, 4, "Int"), h := NumGet(bm, 8, "Int")
    return hbm
}

GalCopyImage(path) {
    hbm := GalLoadBitmap(path, &w, &h)
    BitmapToClipboard(hbm)
    Toast("IMAGE COPIED", w " × " h, Clr.cyan)
}

GalPin(path) {
    hbm := GalLoadBitmap(path, &w, &h)
    MonitorGetWorkArea(MonitorGetPrimary(), &l, &tp, &r, &b)
    fit := Min(1, (r - l) * 0.6 / w, (b - tp) * 0.6 / h)
    if fit < 1 {                                  ; too big: pin a scaled copy
        DllCall("gdi32\DeleteObject", "Ptr", hbm)
        hbm := LoadPicture(path, "w" Round(w * fit) " h" Round(h * fit))
        w := Round(w * fit), h := Round(h * fit)
    }
    PinRect(l + (r - l - w) // 2, tp + (b - tp - h) // 2, w, h, hbm)
}

GalFav(path) {
    SplitPath(path, &fname)
    if GalIsFav(path)
        IniDelete(INI, "Favorites", fname)
    else
        IniWrite(1, INI, "Favorites", fname)
    GalleryLoad()
}

GalRename(path) {
    SplitPath(path, &fname, &dir, &ext, &base)
    r := InputBox("New name (without ." ext "):", "Rename screenshot", "w320 h110", base)
    if r.Result != "OK" || Trim(r.Value) = "" || RegExMatch(r.Value, '[\\/:*?"<>|]')
        return
    newPath := dir "\" Trim(r.Value) "." ext
    if FileExist(newPath)
        return Toast("NAME TAKEN", "A file with that name already exists", Clr.warn)
    FileMove(path, newPath)
    if GalIsFav(path) {
        IniDelete(INI, "Favorites", fname)
        SplitPath(newPath, &nn)
        IniWrite(1, INI, "Favorites", nn)
    }
    GalleryLoad()
}

GalDelete(path) {
    SplitPath(path, &fname)
    if MsgBox("Move " fname " to the recycle bin?", "NEXUS", "YesNo Icon?") != "Yes"
        return
    try FileRecycle(path)
    try IniDelete(INI, "Favorites", fname)
    GalleryClosePreview()
    GalleryLoad()
    Toast("DELETED", fname, Clr.off)
}

; ---- big preview (fills most of the screen, arrows = next/prev)
GalleryPreview(n) {
    global GalPrev, GalSel
    if !n || n > GalFiles.Length
        return
    GalSel := n
    GalleryClosePreview()
    f := GalFiles[n], d := GalDims(f.path)
    MouseGetPos(&mx, &my)
    MonitorGet(MonitorGetPrimary(), &l, &tp, &r, &b)
    loop MonitorGetCount() {
        MonitorGet(A_Index, &ml, &mt, &mr, &mb)
        if mx >= ml && mx < mr && my >= mt && my < mb
            l := ml, tp := mt, r := mr, b := mb
    }
    mw := r - l, mh := b - tp
    fit := Min(1, mw * 0.86 / d[1], (mh * 0.86 - 60) / d[2])
    w := Round(d[1] * fit), h := Round(d[2] * fit)
    g := Gui("+AlwaysOnTop -Caption +ToolWindow -DPIScale", "NEXUS Preview")
    g.BackColor := "050608"
    g.MarginX := 0, g.MarginY := 0
    px := (mw - w) // 2, py := (mh - h - 50) // 2
    g.Add("Text", "x" (px - 2) " y" (py - 2) " w" (w + 4) " h2 Background" Clr.cyan)
    pic := g.Add("Picture", "x" px " y" py " w" w " h" h, "*w" w " *h" h " " f.path)
    SplitPath(f.path, &fname)
    g.SetFont("s11 c" Clr.text, "Bahnschrift")
    g.Add("Text", "x" px " y" (py + h + 12) " w" w " h22", (GalIsFav(f.path) ? "★  " : "") fname "     ·     " d[1] " × " d[2] "     ·     " n " / " GalFiles.Length)
    g.SetFont("s9 c" Clr.dim, "Segoe UI")
    g.Add("Text", "x" px " y" (py + h + 36) " w" w " h18", "← → browse   ·   right-click = menu   ·   click or Esc = close")
    g.OnEvent("Escape", (*) => GalleryClosePreview())
    g.OnEvent("ContextMenu", (*) => GalleryMenu(GalSel))
    pic.OnEvent("Click", (*) => GalleryClosePreview())
    g.Show("x" l " y" tp " w" mw " h" mh)
    WinSetTransparent(250, "ahk_id " g.Hwnd)
    GalPrev := g
    HotIfWinActive("ahk_id " g.Hwnd)
    Hotkey("Left", (*) => GalleryPreview(Max(1, GalSel - 1)), "On")
    Hotkey("Right", (*) => GalleryPreview(Min(GalFiles.Length, GalSel + 1)), "On")
    HotIfWinActive()
    GalleryRender()
}

GalleryClosePreview() {
    global GalPrev
    if GalPrev {
        try GalPrev.Destroy()
        GalPrev := ""
    }
}

; ---------- OVERLAY ----------
PageOverlay() {
    global BuildPage := "overlay"
    Header("GAMING OVERLAY", "Clock, CPU, RAM, session timer and anti-AFK status pinned over everything.")
    Section(138, "OVERLAY")
    UI["ovInfo"] := HRow(156, "Show overlay")
    MakeToggle("x730 y158 w140 h32", () => OvOn, ToggleOverlay)
    HRow(194, "Visibility")
    Font(10, Clr.text)
    d := HAdd("DropDownList", "x600 y198 w270 r8", ["100%  (solid)", "85%", "70%", "60%", "50%", "40%", "30%", "20%"])
    DarkDDL(d)
    d.OnEvent("Change", (ctl, *) => SetOvOpacity([100, 85, 70, 60, 50, 40, 30, 20][ctl.Value]))
    UI["ovOp"] := d
    Section(240, "POSITION")
    Btn("x230 y258 w200 h36", "MOVE  (DRAG IT)", (*) => OverlayMoveStart(), Clr.pink)
    Btn("x440 y258 w200 h36", "SAVE POSITION", (*) => OverlayMoveSave(), Clr.ok)
    Font(9, Clr.dim)
    UI["ovPos"] := HAdd("Text", "x650 y266 w220 h18 Right", "")
    UI["corners"] := Map()
    for c in [["TL", "TOP LEFT", 230], ["TR", "TOP RIGHT", 390], ["BL", "BOTTOM LEFT", 550], ["BR", "BOTTOM RIGHT", 710]]
        UI["corners"][c[1]] := Btn("x" c[3] " y302 w" (c[1] = "BR" ? 160 : 152) " h32", c[2], SetCorner.Bind(c[1]), Clr.dim)
    Section(348, "SESSION  ·  PER-APP FPS")
    Btn("x230 y366 w200 h34", "RESET SESSION TIMER", (*) => ResetSession(), Clr.pink)
    UI["admBtn"] := Btn("x440 y366 w200 h34", "RESTART AS ADMIN", (*) => RestartAsAdmin(), Clr.warn)
    Btn("x650 y366 w220 h34", "FPS WITHOUT ADMIN", (*) => AllowFpsNoAdmin(), Clr.cyan)
    HRow(406, "Always start NEXUS as admin")
    MakeToggle("x730 y408 w140 h30", () => AlwaysAdmin, FlipAlwaysAdmin)
    HRow(442, "Hide from recordings (Medal / OBS)")
    MakeToggle("x730 y444 w140 h30", () => HideRec, FlipHideRec)
    Section(486, "GOOD TO KNOW")
    Font(8, Clr.text)
    HAdd("Text", "x230 y504 w640 h120",
        "•  Shows up in windowed and borderless-fullscreen games. Exclusive fullscreen draws over it, so switch the game to borderless.`n"
      . "•  It's click-through and never steals focus, so it can't mess with your game.`n"
      . "•  CPU / RAM turn yellow above 85%.`n"
      . "•  FPS + ping are for the app you're in. Real per-app FPS uses Windows ETW (needs admin + nexus_etw.ahk next to NEXUS), else it shows screen FPS (avg *).`n"
      . "•  PING `"APP`" = the server that app talks to.  `"NET`" = general internet (when the server doesn't answer pings).`n"
      . "•  Hide from recordings keeps the overlay and wheel out of Medal / OBS / Discord captures (Windows 10 2004 or newer). NEXUS's own screenshots skip them too.")
}

; ---------- WINDOWS ----------
PageWindows() {
    global BuildPage := "windows"
    Header("WINDOWS", "Pin any window on top of everything, and make windows see-through.")
    Section(138, "ALWAYS ON TOP")
    Font(9, Clr.dim)
    UI["onTopKeys"] := HAdd("Text", "x230 y158 w640 h18", "")
    lv := MakeLV("x230 y226 w640 h150 -Multi", ["PINNED WINDOW", "APP"])
    ModCol(lv, 1, 440), ModCol(lv, 2, 176)
    UI["onTopLV"] := lv
    Btn("x230 y384 w200 h36", "UNPIN SELECTED", (*) => UnpinSelected())
    Btn("x440 y384 w200 h36", "UNPIN ALL", (*) => UnpinAll(), Clr.off)
    Section(442, "SEE-THROUGH")
    Font(10, Clr.text, "Consolas")
    UI["transKeys"] := HAdd("Text", "x230 y462 w640 h70", "")
    Btn("x230 y540 w260 h38", "MAKE ALL WINDOWS SOLID AGAIN", (*) => TransResetAll(), Clr.pink)
}

; ---------- ANTI-AFK ----------
PageAfk() {
    global BuildPage := "afk"
    Header("ANTI-AFK", "Keeps you from getting kicked for being idle. Does something small in your game every X seconds.")
    UI["afkInfo"] := HRow(136, "Anti-AFK")
    MakeToggle("x730 y138 w140 h34", () => AfkOn, ToggleAfk)
    Section(188, "GAME")
    Font(10, Clr.text)
    d := HAdd("DropDownList", "x230 y208 w300 r14", [])
    DarkDDL(d)
    d.OnEvent("Change", (ctl, *) => SetAfkTarget(ctl.Text))
    UI["afkDDL"] := d
    Btn("x540 y206 w110 h30", "REFRESH", (*) => AfkFillList())
    UI["afkGrab"] := Btn("x660 y206 w210 h30", "USE ACTIVE WINDOW (3s)", (*) => AfkGrabActive(), Clr.pink)
    Section(256, "WHAT IT DOES")
    Font(10, Clr.text)
    a := HAdd("DropDownList", "x230 y276 w300 r8", AfkActions)
    DarkDDL(a)
    a.OnEvent("Change", (ctl, *) => SetAfkAction(ctl.Text))
    UI["afkAct"] := a
    Font(10, Clr.dim, "Bahnschrift")
    HAdd("Text", "x550 y281 w60 h20", "EVERY")
    UI["afkSec"] := Field(612, 276, 70, 26, "Number Center")
    UI["afkSec"].OnEvent("Change", (ctl, *) => SetAfkInterval(ctl.Value))
    Font(10, Clr.dim, "Bahnschrift")
    HAdd("Text", "x692 y281 w120 h20", "SECONDS")
    Section(322, "OPTIONS")
    HRow(338, "Only when I'm away from the PC")
    MakeToggle("x730 y340 w140 h30", () => AfkIdleOnly, () => FlipAfkOpt("idle"))
    HRow(376, "Bring game to front if it's in the back")
    MakeToggle("x730 y378 w140 h30", () => AfkFocus, () => FlipAfkOpt("focus"))
    Section(428, "STATUS")
    Font(12, Clr.cyan, "Consolas")
    UI["afkStatus"] := HAdd("Text", "x230 y448 w640 h52", "")
    Font(8, Clr.dim)
    HAdd("Text", "x230 y520 w640 h70",
        "•  Roblox kicks you after about 20 minutes idle, so every 120 seconds is plenty.`n"
      . "•  Without `"bring game to front`", it only acts while the game is the focused window.`n"
      . "•  Some games don't allow anti-AFK tools, so check the rules of the game you use it in.")
}

; ---------- SESSIONS ----------
PageSessions() {
    global BuildPage := "sessions"
    Header("SESSIONS", "How long you've spent in each game and app.")
    UI["sessViews"] := Map()
    for v in [["today", "TODAY", 230], ["week", "7 DAYS", 322], ["month", "30 DAYS", 414], ["all", "ALL TIME", 506]]
        UI["sessViews"][v[1]] := Btn("x" v[3] " y138 w86 h32", v[2], SetSessView.Bind(v[1]), Clr.dim)
    Font(10, Clr.text, "Bahnschrift")
    UI["sessTotal"] := HAdd("Text", "x600 y145 w270 h20 Right", "")
    UI["sessRows"] := []
    loop 5 {
        y := 180 + (A_Index - 1) * 30
        Font(10, Clr.text, "Bahnschrift")
        n := HAdd("Text", "x230 y" (y + 5) " w170 h20", "")
        f := HAdd("Text", "x410 y" (y + 9) " w1 h12 Background" Clr.cyan)
        tr := HAdd("Text", "x411 y" (y + 9) " w329 h12 Background" Clr.panel2)
        Font(10, Clr.dim, "Consolas")
        t := HAdd("Text", "x750 y" (y + 5) " w120 h20 Right", "")
        UI["sessRows"].Push({name: n, fill: f, track: tr, time: t, y: y})
    }
    Section(334, "FULL RANKING  —  MOST PLAYED FIRST")
    lv := MakeLV("x230 y352 w640 h178 -Multi", ["#", "APP", "TIME", "SHARE", "DAYS", "LAST USED"])
    ModCol(lv, 1, "40 Right"), ModCol(lv, 2, 214), ModCol(lv, 3, "100 Right")
    ModCol(lv, 4, "70 Right"), ModCol(lv, 5, "60 Right"), ModCol(lv, 6, "130 Right")
    UI["sessLV"] := lv
    Font(10, Clr.text, "Bahnschrift")
    HAdd("Text", "x230 y545 w160 h20", "Track playtime")
    MakeToggle("x400 y540 w110 h30", () => SessOn, FlipSess)
    HAdd("Text", "x540 y545 w200 h20", "Fullscreen apps only (games)")
    MakeToggle("x760 y540 w110 h30", () => SessFullOnly, FlipSessFull)
    Btn("x230 y582 w152 h32", "RESET LOG", (*) => SessReset(), Clr.off)
    Font(8, Clr.dim)
    HAdd("Text", "x400 y584 w470 h32", "Counts the focused app every 5 s. Pauses after 5 min without mouse/keyboard (fullscreen games keep counting).")
}

; ---------- LOCK (ghost mode) ----------
PageLock() {
    global BuildPage := "lock"
    Header("LOCK", "Make an app click-through: you still see it, but clicks go to whatever is behind it.")
    Section(138, "WHICH APP")
    Font(10, Clr.text)
    d := HAdd("DropDownList", "x230 y158 w300 r14", [])
    DarkDDL(d)
    d.OnEvent("Change", (ctl, *) => SetGhostTarget(ctl.Value = 1 ? "" : ctl.Text))
    UI["ghostDDL"] := d
    Btn("x540 y156 w110 h30", "REFRESH", (*) => GhostFillList())
    UI["ghostGrab"] := Btn("x660 y156 w210 h30", "USE ACTIVE WINDOW (3s)", (*) => GhostGrabActive(), Clr.pink)
    Section(204, "WHEN LOCKED")
    HRow(220, "Keep it on top of everything")
    MakeToggle("x730 y222 w140 h30", () => GhostTop, () => FlipGhost("top"))
    Font(8, Clr.dim)
    HAdd("Text", "x230 y258 w640 h30", "Lock only makes the app click-through. Nothing else changes (size, opacity, title bar).`nKeep on top is on so the app doesn't disappear behind your game when you click.")
    Section(382, "LOCKED RIGHT NOW")
    lv := MakeLV("x230 y400 w640 h120 -Multi", ["APP", "WINDOW"])
    ModCol(lv, 1, 170), ModCol(lv, 2, 446)
    UI["ghostLV"] := lv
    Btn("x230 y528 w200 h36", "LOCK / UNLOCK", (*) => GhostToggle(), Clr.cyan)
    Btn("x440 y528 w200 h36", "UNLOCK SELECTED", (*) => GhostUnlockSelected(), Clr.pink)
    Btn("x650 y528 w220 h36", "RESET ALL", (*) => GhostResetAll(), Clr.off)
    Font(9, Clr.dim)
    UI["ghostKeys"] := HAdd("Text", "x230 y576 w640 h40", "")
}

; ---------- AUTO-SORTER ----------
PageSorter() {
    global BuildPage := "sorter"
    Header("AUTO-SORTER", "Sorts new files into folders by type, and finds junk you can delete.")
    UI["sortInfo"] := HRow(132, "Auto-sort (every 5 s)")
    MakeToggle("x730 y134 w140 h30", () => SortOn, ToggleSorter)
    Font(9, Clr.cyan, "Consolas")
    UI["sortFolder"] := HAdd("Text", "x230 y172 w640 h18", "")
    Btn("x230 y194 w152 h32", "CHANGE FOLDER", (*) => PickFolder("sort"))
    Btn("x390 y194 w152 h32", "SORT NOW", (*) => SortNow(true), Clr.pink)
    Btn("x550 y194 w152 h32", "OPEN FOLDER", (*) => OpenFolder(SortFolder))
    HRow(234, "Also sort the Desktop")
    MakeToggle("x730 y236 w140 h30", () => SortDesktop, FlipSortDesktop)
    HRow(270, "Find junk to delete")
    MakeToggle("x730 y272 w140 h30", () => JunkOn, FlipJunk)
    Section(306, "DEEP SCAN  —  CHECKS EVERY SUBFOLDER (ONLY WINDOWS SYSTEM FOLDERS ARE SKIPPED)")
    Btn("x230 y324 w110 h30", "DEEP SCAN", (*) => DeepScanClick(), Clr.pink)
    Btn("x346 y324 w70 h30", "STOP", (*) => DeepStopClick(), Clr.off)
    Btn("x422 y324 w80 h30", "FOLDER", (*) => DeepPickFolder())
    UI["deepFill"] := HAdd("Text", "x508 y334 w1 h10 Background" Clr.cyan)
    UI["deepTrack"] := HAdd("Text", "x509 y334 w297 h10 Background" Clr.line)
    Font(10, Clr.cyan, "Consolas", "bold")
    UI["deepPct"] := HAdd("Text", "x810 y329 w60 h18 Right", "")
    Font(8, Clr.dim, "Consolas")
    UI["deepNow"] := HAdd("Text", "x230 y360 w640 h28", "")
    Section(392, "RECOMMENDED TO DELETE")
    Font(10, Clr.warn, "Bahnschrift", "bold")
    UI["junkSum"] := HAdd("Text", "x230 y410 w640 h20", "")
    lv := MakeLV("x230 y432 w640 h112", ["FILE", "WHY", "SIZE"])
    ModCol(lv, 1, 330), ModCol(lv, 2, 196), ModCol(lv, 3, "90 Right")
    UI["junkLV"] := lv
    lv.OnEvent("ItemSelect", JunkRowSelected)
    lv.OnEvent("DoubleClick", (*) => JunkOpenSelected())
    Btn("x230 y550 w103 h32", "DELETE ALL", (*) => JunkDeleteClick(true), Clr.off)
    Btn("x337 y550 w103 h32", "DELETE SEL.", (*) => JunkDeleteClick(false), Clr.warn)
    Btn("x444 y550 w103 h32", "KEEP ALL", (*) => JunkKeepAllClick(), Clr.ok)
    Btn("x551 y550 w103 h32", "KEEP SEL.", (*) => JunkKeepClick())
    Btn("x658 y550 w103 h32", "OPEN SELECTED", (*) => JunkOpenSelected(), Clr.cyan)
    Btn("x765 y550 w105 h32", "OPEN FOLDER", (*) => OpenFolder(JunkFolder()))
    Font(8, Clr.dim, "Consolas")
    UI["sortLast"] := HAdd("Text", "x230 y590 w640 h30", "")
}

; ---- live "recommended to delete" list while the deep scan runs
global DeepShown := 0, DeepBaseRows := 0, DeepBaseBytes := 0, JunkListBytes := 0

DeepLiveStart() {
    global DeepShown, DeepBaseRows, DeepBaseBytes
    DeepShown := 0
    DeepBaseRows := UI["junkLV"].GetCount()
    DeepBaseBytes := JunkListBytes
}

DeepLiveTick() {
    global DeepShown
    if !HubReady || DeepShown >= DeepResults.Length
        return
    lv := UI["junkLV"]
    lv.Opt("-Redraw")
    bytes := DeepBaseBytes
    while DeepShown < DeepResults.Length {
        DeepShown++
        it := DeepResults[DeepShown]
        lv.Add(, it.name, it.reason, FormatBytes(it.size))
    }
    for it in DeepResults
        bytes += it.size
    lv.Opt("+Redraw")
    n := lv.GetCount()
    UI["junkSum"].Text := n " item" (n = 1 ? "" : "s") " (" FormatBytes(bytes) ") look like junk.  RECOMMENDED: DELETE THEM."
    UI["junkSum"].SetFont("c" Clr.warn)
}

; deep scan progress bar + text
DeepProgress(phase, st, dir, secs := 0) {
    static BW := 298, BX := 508
    WebDeepNote(phase, st, dir, secs)
    if !HubReady
        return
    if phase = "idle" {
        pct := 0
        UI["deepPct"].Text := ""
        UI["deepNow"].Text := "Folder:  " DeepFolder "`nMeasures it first, then checks everything in it. Only Windows system folders are skipped."
    } else if phase = "measure-fast" {
        pct := Mod(secs * 12, 100)              ; moving bar while robocopy measures
        UI["deepPct"].Text := secs "s"
        UI["deepNow"].Text := "MEASURING (fast)   " DeepFolder "`nCounting every subfolder with Windows' robocopy..."
    } else if phase = "measure" {
        pct := 0
        UI["deepPct"].Text := "..."
        UI["deepNow"].Text := "MEASURING   " st.files " files  ·  " FormatBytes(st.total) " so far`n" SubStr(dir, -70)
    } else {
        pct := st.total ? Min(100, Floor(st.done * 100 / st.total)) : 100
        UI["deepPct"].Text := pct "%"
        if phase = "check"
            UI["deepNow"].Text := "CHECKED  " FormatBytes(st.done) " of " FormatBytes(st.total) "  ·  " st.checked " of " st.files " files  ·  "
                . FormatBytes(Max(0, st.total - st.done)) " left  ·  " st.found " junk`n" SubStr(dir, -70)
        else if phase = "done" {
            sk := ""
            for name in st.skipped
                sk .= (sk = "" ? "" : ", ") (name = "links" ? "folder shortcuts" : name)
            UI["deepNow"].Text := "DONE   checked " st.checked " files  ·  " FormatBytes(st.done) "  ·  " st.found " junk (" FormatBytes(st.foundBytes) ") listed below"
                . "`nSkipped on purpose: " (sk = "" ? "nothing" : SubStr(sk, 1, 110))
        }
        else
            UI["deepNow"].Text := "STOPPED   checked " FormatBytes(st.done) " of " FormatBytes(st.total) "  ·  " st.found " junk found so far"
    }
    fw := Max(1, Round(BW * pct / 100))
    UI["deepFill"].Move(, , SC(fw))
    UI["deepFill"].Redraw()
    if fw < BW {
        UI["deepTrack"].Move(SC(BX + fw), , SC(BW - fw))
        UI["deepTrack"].Visible := CurPage = "sorter"
        UI["deepTrack"].Redraw()
    } else
        UI["deepTrack"].Visible := false
    Sleep(-1)
}

; ---------- RENAMER ----------
PageRenamer() {
    global BuildPage := "renamer"
    Header("BULK RENAMER", "Rename a whole folder of files at once. Preview first, undo if you change your mind.")
    Font(9, Clr.cyan, "Consolas")
    UI["renFolder"] := HAdd("Text", "x230 y142 w490 h18", "")
    Btn("x730 y134 w140 h32", "CHANGE FOLDER", (*) => PickFolder("ren"))
    HLabel(230, 182, 120, "ONLY FILES")
    HLabel(360, 182, 250, "NEW NAME PATTERN")
    HLabel(620, 182, 70, "START")
    HLabel(700, 182, 60, "DIGITS")
    HLabel(770, 182, 100, "ORDER")
    UI["renFilter"] := Field(230, 200, 120)
    UI["renFilter"].Value := "*.*"
    UI["renPattern"] := Field(360, 200, 250)
    UI["renPattern"].Value := "{name}_{n}"
    UI["renStart"] := Field(620, 200, 70, 28, "Number")
    UI["renStart"].Value := "1"
    UI["renPad"] := Field(700, 200, 60, 28, "Number")
    UI["renPad"].Value := "3"
    Font(10, Clr.text)
    d := HAdd("DropDownList", "x770 y200 w100 r3", ["By name", "By date"])
    DarkDDL(d)
    d.Value := 1
    UI["renOrder"] := d
    Font(8, Clr.dim, "Consolas")
    HAdd("Text", "x230 y236 w640 h16", "{n} = number    {name} = old name    {date} = file date    {folder} = folder name    e.g.  trip_{n}")
    Btn("x230 y260 w152 h36", "PREVIEW", (*) => RenPreview())
    Btn("x390 y260 w152 h36", "RENAME ALL", (*) => RenGo(), Clr.pink)
    Btn("x550 y260 w152 h36", "UNDO LAST", (*) => (RenUndoLast(RenFolder), RenPreview()), Clr.warn)
    lv := MakeLV("x230 y308 w640 h270", ["OLD NAME", "NEW NAME"])
    ModCol(lv, 1, 308), ModCol(lv, 2, 308)
    UI["renLV"] := lv
    Font(9, Clr.dim)
    UI["renStatus"] := HAdd("Text", "x230 y586 w640 h20", "Pick a folder and press PREVIEW.")
}

; ---------- CLEANER ----------
PageCleaner() {
    global BuildPage := "cleaner"
    Header("TEMP CLEANER", "Free up space from temp files, caches and the recycle bin.")
    Btn("x230 y136 w140 h34", "SCAN", (*) => CleanScanClick())
    Btn("x376 y136 w120 h34", "STOP SCAN", (*) => CleanStopClick(), Clr.off)
    Btn("x502 y136 w170 h34", "CLEAN SELECTED", (*) => CleanRun(), Clr.pink)
    Font(11, Clr.text, "Bahnschrift", "bold")
    UI["cleanTotal"] := HAdd("Text", "x680 y143 w190 h22 Right", "")
    ; progress bar: fill + track side by side
    UI["cleanFill"] := HAdd("Text", "x230 y182 w1 h8 Background" Clr.cyan)
    UI["cleanTrack"] := HAdd("Text", "x231 y182 w569 h8 Background" Clr.panel2)
    Font(10, Clr.cyan, "Consolas", "bold")
    UI["cleanPct"] := HAdd("Text", "x806 y177 w64 h18 Right", "")
    Font(8, Clr.dim, "Consolas")
    UI["cleanNow"] := HAdd("Text", "x230 y194 w640 h16", "")
    UI["cleanRows"] := []
    for i, it in CleanItems {
        y := 214 + (i - 1) * 35
        Font(9, Clr.ok, "Segoe UI", "bold")
        t := HAdd("Text", "x230 y" y " w64 h30 0x200 Center Background" Clr.panel2, "")
        t.OnEvent("Click", UiClick)
        t.OnEvent("Click", CleanToggle.Bind(i))
        HoverBtns[t.Hwnd] := {ctl: t, bg: Clr.panel2}
        Font(10, Clr.text, "Bahnschrift")
        HAdd("Text", "x306 y" (y + 6) " w320 h20", it.name)
        Font(9, Clr.dim, "Consolas")
        s := HAdd("Text", "x630 y" (y + 7) " w240 h20 Right", "not scanned")
        UI["cleanRows"].Push({tog: t, size: s})
    }
    Font(8, Clr.dim)
    HAdd("Text", "x230 y" (214 + CleanItems.Length * 35 + 4) " w640 h40",
        "•  Close your browsers first to clear their caches completely. Files in use are skipped.`n"
      . "•  Temp folders only lose files older than 1 day. Windows temp may need admin rights.")
}

; ---------- THEMES ----------
PageThemes() {
    global BuildPage := "themes"
    Header("THEMES", "Pick a look. NEXUS restarts in a second to apply it.")
    Section(138, "THEME")
    UI["themeLbl"] := Map()
    for i, name in ThemeOrder {
        th := Themes[name]
        x := 230 + Mod(i - 1, 3) * 215
        y := 158 + ((i - 1) // 3) * 80
        a := HAdd("Text", "x" x " y" y " w140 h8 Background" th.cyan)
        b := HAdd("Text", "x" (x + 140) " y" y " w60 h8 Background" th.pink)
        Font(13, th.cyan, "Bahnschrift", "bold")
        l := HAdd("Text", "x" x " y" (y + 8) " w200 h56 0x200 Background" th.panel2, "   " name)
        for c in [a, b, l]
            c.OnEvent("Click", SetTheme.Bind(name))
        UI["themeLbl"][name] := l
    }
    Section(330, "STARTUP")
    HRow(346, "Boot screen")
    MakeToggle("x730 y348 w140 h30", () => BootOn, () => FlipStart("boot"))
    HRow(384, "Boot sound")
    Btn("x560 y386 w150 h30", "PLAY", (*) => (FileExist(BOOTWAV) ? SoundPlay(BOOTWAV) : Toast("NO SOUND FILE", "nexus_boot.wav is missing", Clr.warn)))
    MakeToggle("x730 y386 w140 h30", () => BootSound, () => FlipStart("sound"))
    HRow(422, "Open the hub when NEXUS starts")
    MakeToggle("x730 y424 w140 h30", () => StartHub, () => FlipStart("hub"))
    HRow(460, "Start NEXUS with Windows")
    MakeToggle("x730 y462 w140 h30", () => FileExist(A_Startup "\NEXUS.lnk") != "", () => FlipStart("windows"))
    HRow(536, "Hub size  (restarts NEXUS)")
    Font(10, Clr.text)
    d := HAdd("DropDownList", "x600 y540 w270 r6", ["Auto  (biggest that fits)", "100%", "115%", "130%", "150%"])
    DarkDDL(d)
    d.Value := UiSize = "Auto" ? 1 : UiSize = 100 ? 2 : UiSize = 115 ? 3 : UiSize = 130 ? 4 : 5
    d.OnEvent("Change", (ctl, *) => SetUiSize(["Auto", 100, 115, 130, 150][ctl.Value]))
    HRow(498, "Quiet click sounds")
    MakeToggle("x730 y500 w140 h30", () => ClickSounds, () => FlipStart("clicks"))
    Btn("x230 y584 w200 h34", "REPLAY BOOT SCREEN", (*) => BootScreen(), Clr.pink)
}

; ==== HUB: refresh ===========================================================

ShowPage(name, *) {
    global CurPage
    CurPage := name
    for p, ctls in Pages
        if p != name
            for c in ctls
                c.Visible := false
    for c in Pages[name]
        c.Visible := true
    for n, item in Nav {
        on := (n = name)
        item.ind.Opt("Background" (on ? Clr.cyan : Clr.panel))
        item.lbl.Opt("Background" (on ? Clr.panel2 : Clr.panel))
        item.lbl.SetFont("c" (on ? Clr.text : Clr.dim))
        item.ind.Redraw()
        item.lbl.Redraw()
    }
    if name = "afk"
        AfkFillList()
    if name = "gallery"
        SetTimer(GalleryLoad, -30)
    if name = "sorter" && !DeepBusy && UI["deepPct"].Text = ""
        DeepProgress("idle", {total: 0, files: 0, done: 0, checked: 0, found: 0, foundBytes: 0, skipped: Map()}, "")
    if name = "lock"
        GhostFillList()
    if name = "renamer" && !UI["renLV"].GetCount()
        RenPreview(true)
    if name = "cleaner" && CleanItems.Length && CleanItems[1].size < 0
        SetTimer(CleanScanClick, -50)
    HubRefresh()
}

HubRefresh() {
    if !HubReady
        return
    for t in Toggles {
        getter := t.get
        on := getter()
        t.ctl.Text := on ? "●   ON" : "○   OFF"
        t.ctl.SetFont("c" (on ? Clr.ok : Clr.off))
    }
    UI["masterState"].Text := Master ? "ONLINE" : "OFFLINE"
    UI["masterState"].SetFont("c" (Master ? Clr.ok : Clr.off))
    UI["status"].Text := Master ? "     ●  ONLINE" : "     ●  OFFLINE"
    UI["status"].SetFont("c" (Master ? Clr.ok : Clr.off))
    mk := PrettyKey(ActionById("master").key)
    UI["masterHint"].Text := "Every keybind and snippet on / off at once.   Key:  " mk
    on := 0
    for s in Snips
        on += s.on
    UI["dSnip"].Text := on " of " Snips.Length " active"
    UI["dOv"].Text := "Corner: " CornerName(OvCorner)
    SplitPath(SortFolder, &sf)
    jl := JunkList()
    UI["dSort"].Text := "Watching \" sf (jl.Length ? "   ·   " jl.Length " junk to delete" : "")
    UI["dCap"].Text := CapSave ? "Clipboard + PNG file" : "Clipboard only"
    UI["dAfk"].Text := AfkTarget = "" ? "No game picked" : AfkTarget
    UI["dSess"].Text := "Today: " FormatDur(SessTodayTotal())
    UI["footer"].Text := "HUB  " PrettyKey(ActionById("hub").key) "     ·     MASTER  " mk "     ·     LOCK APP  " PrettyKey(ActionById("lock").key)

    FillKeysLV()
    FillSnipLV()
    for id, l in UI["launchKeys"] {
        st := LaunchState(id)
        l.Text := st[1]
        l.SetFont("c" st[2])
    }

    UI["fmtBtn"].Text := "FORMAT:  " ColorFmt
    UI["colorHint"].Text := "Hotkey: " PrettyKey(ActionById("color").key) "`nClick = copy · Esc = cancel"
    loop 16 {
        has := A_Index <= ColorHist.Length
        UI["sw"][A_Index].Opt("Background" (has ? ColorHist[A_Index] : Clr.panel2))
        UI["sw"][A_Index].Redraw()
        UI["swl"][A_Index].Text := has ? "#" ColorHist[A_Index] : "—"
    }

    UI["capKeys"].Text := "REGION      " KeyLine("shot_region") "`nSCREEN      " KeyLine("shot_full")
        . "`nWINDOW      " KeyLine("shot_window") "`nPIN         " KeyLine("pin") "`nREAD TEXT   " KeyLine("ocr")
    UI["capInfo"].Text := "Clipboard always · files optional"
    UI["capFolder"].Text := "→  " CapFolder
    UI["pinInfo"].Text := Pins.Count " pin" (Pins.Count = 1 ? "" : "s") " open.   Drag to move · scroll to fade · right-click or Esc to close."

    WheelRefresh()
    UI["ovInfo"].Text := "Toggle key: " PrettyKey(ActionById("overlay").key)
    UI["admBtn"].Text := A_IsAdmin ? "RUNNING AS ADMIN" : "RESTART AS ADMIN"
    for c, b in UI["corners"]
        b.SetFont("c" (c = OvCorner && OvX = "" ? Clr.cyan : Clr.dim))
    UI["ovPos"].Text := OvMoving ? "MOVING - drag it!" : OvX != "" ? "custom: " OvX ", " OvY : "corner: " CornerName(OvCorner)
    ops := [100, 85, 70, 60, 50, 40, 30, 20], oi := 4
    for i, v in ops
        if v = OvOpacity
            oi := i
    UI["ovOp"].Value := oi

    UI["onTopKeys"].Text := "Key: " KeyLine("ontop") "   ·   pins the window you're in. Press again to unpin."
    lv := UI["onTopLV"]
    lv.Delete()
    for hwnd in OnTop {
        try lv.Add(, "  " WinGetTitle(hwnd), WinGetProcessName(hwnd))
    }
    UI["transKeys"].Text := "MORE SOLID      " KeyLine("trans_up") "`nSEE-THROUGH     " KeyLine("trans_down")
        . "`nRESET           " KeyLine("trans_reset") "`n(works on the window under your mouse)"

    AfkRefresh()
    SessRefresh()
    GhostRefresh()
    SorterRefresh(jl)
    UI["renFolder"].Text := "→  " RenFolder
    CleanRefresh()
    for name, l in UI["themeLbl"]
        l.Text := "   " name (name = ThemeName ? "      ● ACTIVE" : "")
}

KeyLine(id) {
    a := ActionById(id)
    return PrettyKey(a.key) (a.on ? "" : "   (disabled)")
}

CornerName(c) => c = "TL" ? "top left" : c = "TR" ? "top right" : c = "BL" ? "bottom left" : "bottom right"

FillKeysLV() {
    lv := UI["keysLV"]
    sel := lv.GetNext()
    lv.Opt("-Redraw")
    lv.Delete()
    for a in Actions
        lv.Add(, "  " a.name, PrettyKey(a.key), a.on ? "●  ON" : "○  OFF")
    lv.Opt("+Redraw")
    if sel
        lv.Modify(sel, "Select Focus Vis")
}

FillSnipLV() {
    lv := UI["snipLV"]
    sel := lv.GetNext()
    lv.Opt("-Redraw")
    lv.Delete()
    for s in Snips
        lv.Add(, s.on ? "  ●  ON" : "  ○  OFF", s.trig, SnipHide ? "••••••••••" : StrReplace(s.text, "`n", " ¶ "))
    UI["snipHideBtn"].Text := SnipHide ? "SHOW TEXT" : "HIDE TEXT"
    UI["snipHideInfo"].Text := SnipHide ? "Text is hidden (safe for streaming). Leave TEXT empty + SAVE to keep a snippet's text." : "Text is visible."
    lv.Opt("+Redraw")
    if sel && sel <= Snips.Length
        lv.Modify(sel, "Select Focus Vis")
}

AfkRefresh() {
    if !HubReady
        return
    UI["afkInfo"].Text := AfkOn ? "Running  ·  " PrettyKey(ActionById("afk").key) : "Off  ·  key " PrettyKey(ActionById("afk").key)
    try UI["afkAct"].Text := AfkAction
    if UI["afkSec"].Value != String(AfkInterval) && !(WinActive("ahk_id " Hub.Hwnd) && ControlGetFocus("ahk_id " Hub.Hwnd) = UI["afkSec"].Hwnd)
        UI["afkSec"].Value := AfkInterval
    running := AfkTarget != "" && WinExist("ahk_exe " AfkTarget)
    if !AfkOn
        st := "OFF" (AfkTarget = "" ? "  ·  pick a game above" : "  ·  game: " AfkTarget (running ? "  (running)" : "  (not running)"))
    else if !running
        st := "WAITING  ·  " AfkTarget " is not running"
    else if AfkIdleOnly && A_TimeIdlePhysical < 3000
        st := "STANDBY  ·  you're at the PC  ·  " AfkCount " actions done"
    else
        st := "ACTIVE  ·  next in " AfkNextIn() "s  ·  " AfkCount " actions done"
    UI["afkStatus"].Text := st
    UI["afkStatus"].SetFont("c" (AfkOn ? (running ? Clr.ok : Clr.warn) : Clr.dim))
}

AfkFillList() {
    if !HubReady
        return
    procs := Map()
    procs.CaseSense := "Off"
    for hwnd in WinGetList() {
        try {
            if WinGetTitle(hwnd) = "" || !(WinGetStyle(hwnd) & 0x10000000)
                continue
            p := WinGetProcessName(hwnd)
            if !SessSkip.Has(StrLower(p))
                procs[p] := 1
        }
    }
    if AfkTarget != ""
        procs[AfkTarget] := 1
    list := []
    for p in procs
        list.Push(p)
    d := UI["afkDDL"]
    d.Delete()
    d.Add(list)
    if AfkTarget != ""
        try d.Text := AfkTarget
}

AfkGrabActive() {
    UI["afkGrab"].Text := "CLICK YOUR GAME..."
    SetTimer(AfkGrabDone, -3000)
}

AfkGrabDone() {
    try SetAfkTarget(WinGetProcessName("A"))
    UI["afkGrab"].Text := "USE ACTIVE WINDOW (3s)"
    AfkFillList()
    Toast("ANTI-AFK TARGET", AfkTarget, Clr.pink)
}

SetAfkTarget(p) {
    global AfkTarget
    if p = "" || (Hub && WinExist("ahk_id " Hub.Hwnd) && p = WinGetProcessName("ahk_id " Hub.Hwnd))
        return
    AfkTarget := p
    SaveSettings()
    HubRefresh()
}

SetAfkAction(a) {
    global AfkAction
    AfkAction := a
    SaveSettings()
}

SetAfkInterval(v) {
    global AfkInterval
    if !IsInteger(v) || v < 10
        return
    AfkInterval := Integer(v)
    SaveSettings()
}

FlipAfkOpt(which) {
    global AfkIdleOnly, AfkFocus
    if which = "idle"
        AfkIdleOnly := !AfkIdleOnly
    else
        AfkFocus := !AfkFocus
    SaveSettings()
    HubRefresh()
}

SessTodayTotal() {
    day := FormatTime(, "yyyy-MM-dd"), t := 0
    if SessData.Has(day)
        for exe, s in SessData[day]
            t += s
    return t
}

SessRefresh() {
    if !HubReady
        return
    arr := SessTotals(SessView)
    total := 0
    for it in arr
        total += it.secs
    UI["sessTotal"].Text := "TOTAL  " FormatDur(total) "   ·   " arr.Length " app" (arr.Length = 1 ? "" : "s")
    for v, b in UI["sessViews"]
        b.SetFont("c" (v = SessView ? Clr.cyan : Clr.dim))
    top := arr.Length ? arr[1].secs : 1
    for i, r in UI["sessRows"] {
        if i <= arr.Length {
            it := arr[i]
            fw := Max(2, Round(330 * it.secs / top))
            r.name.Text := it.name
            r.time.Text := FormatDur(it.secs)
            r.fill.Move(, , SC(fw))
            r.fill.Visible := CurPage = "sessions"
            r.fill.Opt("Background" (i = 1 ? Clr.pink : Clr.cyan))
            r.fill.Redraw()
            if fw < 330 {
                r.track.Move(SC(410 + fw), , SC(330 - fw))
                r.track.Visible := CurPage = "sessions"
            } else
                r.track.Visible := false
        } else {
            r.name.Text := i = 1 ? "Nothing tracked yet. Go play something." : ""
            r.time.Text := ""
            r.fill.Visible := false
            r.track.Visible := false
        }
    }
    lv := UI["sessLV"]
    sel := lv.GetNext()
    lv.Opt("-Redraw")
    lv.Delete()
    today := FormatTime(, "yyyy-MM-dd")
    yday := FormatTime(DateAdd(A_Now, -1, "Days"), "yyyy-MM-dd")
    for i, it in arr {
        share := total ? Round(it.secs * 100 / total, 1) "%" : "-"
        lastTxt := it.last = today ? "today" : it.last = yday ? "yesterday" : it.last
        lv.Add(, i, it.name, FormatDur(it.secs), share, it.days, lastTxt)
    }
    lv.Opt("+Redraw")
    if sel
        try lv.Modify(sel, "Select Vis")
}

SetSessView(v, *) {
    global SessView
    SessView := v
    SessRefresh()
}

GhostRefresh() {
    lv := UI["ghostLV"]
    lv.Opt("-Redraw")
    lv.Delete()
    for hwnd, o in Ghosts {
        t := ""
        try t := WinGetTitle(hwnd)
        lv.Add(, o.exe, t)
    }
    lv.Opt("+Redraw")
    try UI["ghostDDL"].Text := GhostTarget = "" ? "Active window (the one you're in)" : GhostTarget
    UI["ghostKeys"].Text := "Lock / unlock:  " KeyLine("lock") "      ·      Reset all:  " KeyLine("unlock")
        . "`nLocked apps are unlocked automatically when NEXUS closes."
}

GhostFillList() {
    if !HubReady
        return
    procs := Map()
    procs.CaseSense := "Off"
    for hwnd in WinGetList() {
        try {
            if WinGetTitle(hwnd) = "" || !(WinGetStyle(hwnd) & 0x10000000)
                continue
            p := WinGetProcessName(hwnd)
            if !SessSkip.Has(StrLower(p))
                procs[p] := 1
        }
    }
    if GhostTarget != ""
        procs[GhostTarget] := 1
    list := ["Active window (the one you're in)"]
    for p in procs
        list.Push(p)
    d := UI["ghostDDL"]
    d.Delete()
    d.Add(list)
    d.Value := 1
    if GhostTarget != ""
        try d.Text := GhostTarget
}

GhostGrabActive() {
    UI["ghostGrab"].Text := "CLICK THE APP..."
    SetTimer(GhostGrabDone, -3000)
}

GhostGrabDone() {
    try SetGhostTarget(WinGetProcessName("A"))
    UI["ghostGrab"].Text := "USE ACTIVE WINDOW (3s)"
    GhostFillList()
    Toast("LOCK TARGET", GhostTarget = "" ? "Active window" : GhostTarget, Clr.pink)
}

SetGhostTarget(p) {
    global GhostTarget
    if p != "" && Hub && p = WinGetProcessName("ahk_id " Hub.Hwnd)
        return
    GhostTarget := p
    SaveSettings()
    HubRefresh()
}

SetGhostOpacity(idx) {
    global GhostOpacity
    GhostOpacity := [100, 90, 80, 74, 60, 50, 40, 30][idx]
    SaveSettings()
    for hwnd in Ghosts
        try WinSetTransparent(Round(GhostOpacity * 255 / 100), hwnd)
}

FlipGhost(which) {
    global GhostNoFrame, GhostTop, GhostCenter
    if which = "frame"
        GhostNoFrame := !GhostNoFrame
    else if which = "top"
        GhostTop := !GhostTop
    else
        GhostCenter := !GhostCenter
    SaveSettings()
    HubRefresh()
}

GhostUnlockSelected() {
    row := UI["ghostLV"].GetNext()
    if !row
        return Toast("SELECT AN APP", "Click a row in the list first", Clr.dim)
    i := 0
    for hwnd in Ghosts.Clone() {
        if ++i = row
            return GhostUnlock(hwnd, true)
    }
}

SorterRefresh(jl := "") {
    global JunkListBytes, DeepShown, DeepBaseBytes
    if !IsObject(jl)
        jl := JunkList()
    UI["sortInfo"].Text := SortOn ? "Running" : "Stopped"
    UI["sortFolder"].Text := "→  " SortFolder (SortDesktop ? "     +  Desktop" : "")
    bytes := 0
    lv := UI["junkLV"]
    lv.Opt("-Redraw")
    lv.Delete()
    for it in jl {
        lv.Add(, it.name, it.reason, FormatBytes(it.size))
        bytes += it.size
    }
    lv.Opt("+Redraw")
    JunkListBytes := bytes
    if DeepBusy {                                ; keep the live list in sync
        DeepShown := DeepResults.Length
        db := 0
        for it in DeepResults
            db += it.size
        DeepBaseBytes := bytes - db
    }
    if jl.Length
        UI["junkSum"].Text := jl.Length " item" (jl.Length = 1 ? "" : "s") " (" FormatBytes(bytes) ") look like junk.  RECOMMENDED: DELETE THEM."
    else
        UI["junkSum"].Text := "Nothing to delete right now."
    UI["junkSum"].SetFont("c" (jl.Length ? Clr.warn : Clr.dim))
    txt := ""
    for i, e in SortLog {
        if i > 2
            break
        txt .= e.time "   " e.name "   →  " e.cat "`n"
    }
    UI["sortLast"].Text := txt = "" ? "Nothing moved yet this session." : txt
}

JunkSelected(all) {
    jl := JunkList(), out := []
    if all
        return jl
    row := 0
    while row := UI["junkLV"].GetNext(row) {
        name := UI["junkLV"].GetText(row, 1)
        for it in jl
            if it.name = name
                out.Push(it)
    }
    return out
}

JunkDeleteClick(all) {
    items := JunkSelected(all)
    if !items.Length
        return Toast(all ? "NOTHING TO DELETE" : "SELECT FILES FIRST", all ? "The junk folder is empty" : "Click rows in the list (Ctrl+click for more)", Clr.dim)
    if MsgBox("Move " items.Length " file" (items.Length = 1 ? "" : "s") " to the recycle bin?", "NEXUS", "YesNo Icon?") = "Yes"
        JunkDelete(items)
}

global JunkLastPick := ""

; remembers the most recently selected junk file
JunkRowSelected(lv, row, selected) {
    global JunkLastPick
    if selected && row
        JunkLastPick := lv.GetText(row, 1)
}

; opens the junk folder with the most recently selected file highlighted
JunkOpenSelected() {
    if JunkLastPick = ""
        return Toast("SELECT A FILE FIRST", "Click a file in the list", Clr.dim)
    p := JunkFolder() "\" JunkLastPick
    for it in JunkList()
        if it.name = JunkLastPick
            p := it.path
    if !FileExist(p)
        return Toast("FILE IS GONE", JunkLastPick, Clr.warn)
    Run('explorer.exe /select,"' p '"')
}

ShowLastShot() {
    if LastShot = "" || !FileExist(LastShot)
        return Toast("NO SAVED SHOT YET", "Take a screenshot with saving on", Clr.dim)
    Run('explorer.exe /select,"' LastShot '"')
}

JunkKeepAllClick() {
    items := JunkList()
    if !items.Length
        return Toast("NOTHING TO KEEP", "The junk folder is empty", Clr.dim)
    if MsgBox("Keep all " items.Length " files?`nThey move back into Downloads and won't be flagged again.", "NEXUS", "YesNo Icon?") = "Yes"
        JunkKeep(items)
}

JunkKeepClick() {
    items := JunkSelected(false)
    if !items.Length
        return Toast("SELECT FILES FIRST", "Click the rows you want to keep", Clr.dim)
    JunkKeep(items)
}

RenReadOpts(&filter, &pattern, &start, &pad, &byDate) {
    filter := Trim(UI["renFilter"].Value)
    pattern := Trim(UI["renPattern"].Value)
    start := IsInteger(UI["renStart"].Value) ? Integer(UI["renStart"].Value) : 1
    pad := IsInteger(UI["renPad"].Value) ? Max(1, Min(9, Integer(UI["renPad"].Value))) : 1
    byDate := UI["renOrder"].Value = 2
    if pattern = ""
        pattern := "{name}"
}

RenPreview(quiet := false) {
    global RenPlanList
    RenReadOpts(&filter, &pattern, &start, &pad, &byDate)
    RenPlanList := RenBuild(RenFolder, filter, pattern, start, pad, byDate)
    lv := UI["renLV"]
    lv.Opt("-Redraw")
    lv.Delete()
    bad := 0
    for i, it in RenPlanList {
        if i > 500
            break
        lv.Add(, it.old, it.bad ? "✕  invalid name" : it.new)
        bad += it.bad
    }
    lv.Opt("+Redraw")
    UI["renStatus"].Text := RenPlanList.Length " file" (RenPlanList.Length = 1 ? "" : "s") " match"
        . (bad ? "   ·   " bad " invalid name(s) will be skipped" : "") (RenUndo.Length ? "   ·   undo available" : "")
}

RenGo() {
    RenPreview()
    if !RenPlanList.Length
        return Toast("NO FILES", "Nothing in that folder matches the filter", Clr.dim)
    if MsgBox("Rename " RenPlanList.Length " files in`n" RenFolder "?", "NEXUS RENAMER", "YesNo Icon?") != "Yes"
        return
    RenApply(RenFolder, RenPlanList)
    RenPreview()
}

CleanScanClick(*) {
    global CleanBusy, CleanStop
    if CleanBusy
        return
    CleanBusy := true, CleanStop := false
    UI["cleanTotal"].Text := "SCANNING..."
    for r in UI["cleanRows"]
        r.size.Text := "..."
    done := CleanScan()
    CleanBusy := false
    CleanRefresh()
    if !done {
        UI["cleanNow"].Text := "Scan stopped. Unscanned items show as `"not scanned`"."
        UI["cleanPct"].Text := "STOP"
    }
}

CleanStopClick() {
    global CleanStop
    if !CleanBusy
        return Toast("NOT SCANNING", "Press SCAN to start", Clr.dim)
    CleanStop := true
}

; updates the progress bar: done/total items, current item name, files counted so far
CleanProgress(done, total, name, files) {
    WebCleanNote(done, total, name, files)
    if !HubReady
        return
    pct := total ? Round(done * 100 / total) : 0
    if name != "" && files && total
        pct := Min(99, Round((done + 0.5) * 100 / total))
    fw := Max(1, Round(570 * pct / 100))
    UI["cleanFill"].Move(, , SC(fw))
    if fw < 570 {
        UI["cleanTrack"].Visible := CurPage = "cleaner"
        UI["cleanTrack"].Move(SC(230 + fw), , SC(570 - fw))
    } else
        UI["cleanTrack"].Visible := false
    UI["cleanPct"].Text := pct "%"
    UI["cleanNow"].Text := name = "" ? "Scan complete." : "Scanning  " name (files ? "   ·   " files " files" : "") "..."
    Sleep(-1)          ; let the window repaint
}

CleanRefresh() {
    if !HubReady
        return
    total := 0, scanned := false
    for i, it in CleanItems {
        r := UI["cleanRows"][i]
        r.tog.Text := it.sel ? "ON" : "OFF"
        r.tog.SetFont("c" (it.sel ? Clr.ok : Clr.off))
        if it.size < 0
            r.size.Text := "not scanned"
        else {
            scanned := true
            p := (it.id = "recycle" || it.dirs) ? A_Temp : CleanPath(it)
            if p = "" || !(it.id = "recycle" || DirExist(p))
                r.size.Text := "not found"
            else if it.size = 0
                r.size.Text := "empty"
            else if it.dirs
                r.size.Text := it.dirCount " folders  ·  " FormatBytes(it.size)
            else
                r.size.Text := FormatBytes(it.size) "  ·  " it.count " files"
            if it.sel
                total += it.size
        }
    }
    UI["cleanTotal"].Text := scanned ? "SELECTED:  " FormatBytes(total) : ""
}

CleanToggle(i, *) {
    CleanItems[i].sel := !CleanItems[i].sel
    CleanRefresh()
}

; ---- keybind page actions ----
SelectedAction() {
    row := UI["keysLV"].GetNext()
    if !row {
        Toast("SELECT AN ACTION", "Click a row in the list first", Clr.warn)
        return 0
    }
    return Actions[row]
}

RebindSelected() {
    a := SelectedAction()
    if !a
        return
    UI["keyPrompt"].Text := "▶  PRESS NEW KEY FOR  " StrUpper(a.name) "   ·   ESC = CANCEL"
    k := CaptureKey()
    UI["keyPrompt"].Text := ""
    if k = "" || k = "ESC"
        return
    for b in Actions {
        if b != a && b.key = k {
            b.key := ""
            ApplyHotkey(b)
            Toast("KEY MOVED", PrettyKey(k) " was taken from " b.name, Clr.warn)
        }
    }
    a.key := k
    ApplyHotkey(a)
    SaveSettings()
    HubRefresh()
}

ClearSelected() {
    a := SelectedAction()
    if !a
        return
    a.key := ""
    ApplyHotkey(a)
    SaveSettings()
    HubRefresh()
}

FlipSelected() {
    a := SelectedAction()
    if !a
        return
    a.on := !a.on
    ApplyHotkey(a)
    SaveSettings()
    HubRefresh()
}

DefaultSelected() {
    a := SelectedAction()
    if !a
        return
    for b in Actions {
        if b != a && a.def != "" && b.key = a.def {
            b.key := ""
            ApplyHotkey(b)
        }
    }
    a.key := a.def
    a.on := true
    ApplyHotkey(a)
    SaveSettings()
    HubRefresh()
}

; ---- snippet page actions ----
SnipSelected(lv, row, selected) {
    if !selected || row > Snips.Length
        return
    UI["snipTrig"].Value := Snips[row].trig
    UI["snipText"].Value := SnipHide ? "" : Snips[row].text
}

FlipSnipHide() {
    global SnipHide
    SnipHide := !SnipHide
    if SnipHide
        UI["snipText"].Value := ""
    else if row := UI["snipLV"].GetNext()
        UI["snipText"].Value := Snips[row].text
    SaveSettings()
    HubRefresh()
}

SnipSave() {
    trig := Trim(UI["snipTrig"].Value)
    text := StrReplace(UI["snipText"].Value, "`r`n", "`n")
    if trig = ""
        return Toast("NEED A TRIGGER", "e.g.  `;mail", Clr.warn)
    if RegExMatch(trig, "\s")
        return Toast("NO SPACES", "Triggers can't contain spaces", Clr.warn)
    if StrLen(trig) > 40
        return Toast("TOO LONG", "Keep triggers under 40 characters", Clr.warn)
    if text = "" && SnipHide {                  ; hidden mode: empty box = keep the old text
        for s in Snips
            if s.trig = trig
                text := s.text
    }
    if text = ""
        return Toast("NEED SOME TEXT", "What should " trig " turn into?", Clr.warn)
    for s in Snips {
        if s.trig = trig {
            s.trig := trig, s.text := text
            SaveSnips(), ApplySnips(), HubRefresh()
            return Toast("SNIPPET UPDATED", trig, Clr.ok)
        }
    }
    Snips.Push({trig: trig, text: text, on: true})
    SaveSnips(), ApplySnips(), HubRefresh()
    Toast("SNIPPET ADDED", trig "  →  " SubStr(StrReplace(text, "`n", " "), 1, 40), Clr.ok)
}

SelectedSnip() {
    row := UI["snipLV"].GetNext()
    if !row || row > Snips.Length {
        Toast("SELECT A SNIPPET", "Click a row in the list first", Clr.warn)
        return 0
    }
    return row
}

SnipDelete() {
    row := SelectedSnip()
    if !row
        return
    t := Snips[row].trig
    Snips.RemoveAt(row)
    SaveSnips(), ApplySnips()
    UI["snipTrig"].Value := "", UI["snipText"].Value := ""
    HubRefresh()
    Toast("SNIPPET DELETED", t, Clr.off)
}

SnipFlip() {
    row := SelectedSnip()
    if !row
        return
    Snips[row].on := !Snips[row].on
    SaveSnips(), ApplySnips(), HubRefresh()
}

FlipSnippets() {
    global SnippetsOn
    SnippetsOn := !SnippetsOn
    ApplySnips()
    SaveSettings()
    HubRefresh()
}

; ---- misc page actions ----
FlipCapSave() {
    global CapSave
    CapSave := !CapSave
    SaveSettings()
    HubRefresh()
}

FlipColorFmt() {
    global ColorFmt
    ColorFmt := ColorFmt = "HEX" ? "RGB" : "HEX"
    SaveSettings()
    HubRefresh()
}

FlipOnTopBorder() {
    global OnTopBorder
    OnTopBorder := !OnTopBorder
    SaveSettings()
    HubRefresh()
    Toast("BORDER " (OnTopBorder ? "ON" : "OFF"), "Applies to windows you pin from now on", Clr.cyan)
}

UnpinSelected() {
    row := UI["onTopLV"].GetNext()
    if !row
        return Toast("SELECT A WINDOW", "Click a row in the list first", Clr.dim)
    i := 0
    for hwnd in OnTop.Clone() {
        if ++i = row
            return UnpinTop(hwnd)
    }
}

UnpinAll() {
    for hwnd in OnTop.Clone()
        UnpinTop(hwnd)
}

FlipSess() {
    global SessOn
    SessOn := !SessOn
    SaveSettings()
    HubRefresh()
}

FlipSessFull() {
    global SessFullOnly
    SessFullOnly := !SessFullOnly
    SaveSettings()
    HubRefresh()
}

FlipSortDesktop() {
    global SortDesktop
    SortDesktop := !SortDesktop
    SaveSettings()
    HubRefresh()
}

FlipJunk() {
    global JunkOn
    JunkOn := !JunkOn
    SaveSettings()
    HubRefresh()
}

FlipStart(which) {
    global BootOn, BootSound, StartHub, ClickSounds
    switch which {
        case "boot":
            BootOn := !BootOn
        case "sound":
            BootSound := !BootSound
        case "hub":
            StartHub := !StartHub
        case "clicks":
            ClickSounds := !ClickSounds
        case "windows":
            lnk := A_Startup "\NEXUS.lnk"
            if FileExist(lnk)
                FileDelete(lnk)
            else
                FileCreateShortcut(A_ScriptFullPath, lnk, A_ScriptDir, , "NEXUS control hub")
    }
    SaveSettings()
    HubRefresh()
}

SetUiSize(v) {
    global UiSize
    UiSize := v
    SaveSettings()
    SessSave()
    Reload()
}

SetTheme(name, *) {
    global ThemeName
    if name = ThemeName
        return
    ThemeName := name
    SaveSettings()
    SessSave()
    Reload()
}

CopySwatch(i, *) {
    if i > ColorHist.Length
        return
    A_Clipboard := FormatColor(ColorHist[i])
    Toast("COLOR COPIED", FormatColor(ColorHist[i]), ColorHist[i])
}

SetCorner(c, *) {
    global OvCorner, OvX, OvY
    OvCorner := c, OvX := "", OvY := ""        ; corners replace a dragged position
    OverlayPlace()
    SaveSettings()
    HubRefresh()
}

ResetSession() {
    global OvStart
    OvStart := A_TickCount
    OverlayTick()
    Toast("SESSION RESET", "Timer back to 00:00:00", Clr.pink)
}

PickFolder(which) {
    global CapFolder, SortFolder, RenFolder
    cur := which = "cap" ? CapFolder : which = "sort" ? SortFolder : RenFolder
    f := DirSelect("*" cur, 3, "Pick a folder")
    if f = ""
        return
    if which = "cap"
        CapFolder := f
    else if which = "sort"
        SortFolder := f
    else {
        RenFolder := f
        RenPreview(true)
    }
    SaveSettings()
    HubRefresh()
}

OpenFolder(p) {
    try DirCreate(p)
    Run('explorer.exe "' p '"')
}

; ---- window behaviour ----
ToggleHub(*) {
    if Hub && HubShown && DllCall("IsWindowVisible", "Ptr", Hub.Hwnd)
        Hub.Hide()                           ; old hub window: never shown any more
    if WebUse() {
        w := WebWin()
        if w && WinActive(w)
            return WebHide()
        return WebShow()
    }
    if Hub && HubShown && WinActive("ahk_id " Hub.Hwnd)
        HideHub()
    else
        ShowHub()
}

ShowHub(*) {
    global HubShown
    if !ClassicForce {                       ; the web hub is the only hub now
        if WebUse()
            WebShow()
        else
            Toast("HUB CAN'T OPEN", "NEXUS needs Python and Chrome / Brave / Edge for the hub. Keybinds still work.", Clr.off)
        return
    }
    if !HubReady
        return
    HubRefresh()
    if !HubShown {
        px := IniRead(INI, "Hub", "X", ""), py := IniRead(INI, "Hub", "Y", "")
        pos := (IsInteger(px) && IsInteger(py) && OnScreen(px, py)) ? " x" px " y" py : " Center"
        Hub.Show("w" SC(HubW) " h" SC(HubH) pos)
        HubShown := true
        try DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", Hub.Hwnd, "UInt", 33, "Int*", 2, "UInt", 4)  ; rounded corners (Win11)
    } else
        Hub.Show()
    WinActivate("ahk_id " Hub.Hwnd)
}

HubSavePos() {
    if !HubShown
        return
    try {
        WinGetPos(&x, &y, , , "ahk_id " Hub.Hwnd)
        if WinGetMinMax("ahk_id " Hub.Hwnd) != -1 && DllCall("IsWindowVisible", "Ptr", Hub.Hwnd) {
            IniWrite(x, INI, "Hub", "X")
            IniWrite(y, INI, "Hub", "Y")
        }
    }
    IniWrite(CurPage, INI, "Hub", "Page")
}

OnScreen(x, y) {
    return x >= SysGet(76) - 50 && y >= SysGet(77) - 10 && x < SysGet(76) + SysGet(78) - 100 && y < SysGet(77) + SysGet(79) - 100
}

HideHub() {
    global HubHidTip
    HubSavePos()
    Hub.Hide()
    if !HubHidTip {
        HubHidTip := true
        Toast("STILL RUNNING", "Reopen with " PrettyKey(ActionById("hub").key) " or the tray icon", Clr.cyan)
    }
}

HubLiveTick() {
    if !HubReady || !HubShown || !WinExist("ahk_id " Hub.Hwnd) || !DllCall("IsWindowVisible", "Ptr", Hub.Hwnd)
        return
    if CurPage = "afk"
        AfkRefresh()
    else if CurPage = "sessions"
        SessRefresh()
    else if CurPage = "launch"
        for id, l in UI["launchKeys"] {
            st := LaunchState(id)
            l.Text := st[1]
            l.SetFont("c" st[2])
        }
}

OnHubMouseMove(wParam, lParam, msg, hwnd) {
    global HoverHwnd
    if hwnd = HoverHwnd
        return
    HoverOff()
    if HoverBtns.Has(hwnd) {
        b := HoverBtns[hwnd]
        b.ctl.Opt("Background" Clr.hover)
        b.ctl.Redraw()
        HoverHwnd := hwnd
        SetTimer(HoverCheck, 80)
    }
}

HoverCheck() {
    MouseGetPos(, , , &c, 2)
    if c != HoverHwnd
        HoverOff()
}

HoverOff() {
    global HoverHwnd
    if HoverHwnd && HoverBtns.Has(HoverHwnd) {
        b := HoverBtns[HoverHwnd]
        try {
            b.ctl.Opt("Background" b.bg)
            b.ctl.Redraw()
        }
    }
    HoverHwnd := 0
    SetTimer(HoverCheck, 0)
}

OnHubLButton(wParam, lParam, msg, hwnd) {
    if Hub && hwnd = Hub.Hwnd
        PostMessage(0xA1, 2, 0, , "ahk_id " Hub.Hwnd)   ; drag the hub from any empty spot
    else if Pins.Has(hwnd)
        PostMessage(0xA1, 2, 0, , "ahk_id " hwnd)       ; drag a pinned screenshot
    else if OvMoving && OvGui && DllCall("GetAncestor", "Ptr", hwnd, "UInt", 2, "Ptr") = OvGui.Hwnd
        PostMessage(0xA1, 2, 0, , "ahk_id " OvGui.Hwnd) ; drag the overlay in move mode
}

; ==== STEERING WHEEL (mouse steering, from beamng_mouse_wheel.ahk) ============
; On-screen wheel: hold left-click on it and drag. With vJoy installed it is an exact analog axis,
; otherwise it pulses A / D. Drawn with GDI+ in the hub's theme colors.

global WhOn := false, WhSize := 360, WhMax := 270, WhMode := "radial", WhSpring := true, WhX := "", WhY := ""
global WhAngle := 0, WhDrawn := "", WhDrawnDrag := false, WhDrag := false, WhLastAng := 0
global WhAcc := 0, WhKeyHeld := "", WhLastVal := -1
global WhGui := 0, WhHwnd := 0, WhVJoy := false, WhVJoyId := 1, WhStatus := ""
global HideRec := true

; ---- keep NEXUS overlays out of recordings / clips (Medal, OBS, Discord...) ----
CaptureHide(hwnd) {
    if hwnd
        try DllCall("user32\SetWindowDisplayAffinity", "Ptr", hwnd, "UInt", HideRec ? 0x11 : 0, "Int")
}

ApplyHideRec() {
    if OvGui
        CaptureHide(OvGui.Hwnd)
    if WhOn
        CaptureHide(WhHwnd)
}

FlipHideRec() {
    global HideRec
    HideRec := !HideRec
    SaveSettings()
    ApplyHideRec()
    Toast(HideRec ? "HIDDEN FROM RECORDINGS" : "VISIBLE IN RECORDINGS", HideRec ? "Overlay + wheel won't show in Medal / OBS clips" : "Overlay + wheel will show in clips", HideRec ? Clr.ok : Clr.warn)
    HubRefresh()
}

; ---- colors: hex "RRGGBB" from the theme -> GDI+ ARGB
WhC(hex, a := 255) => Integer("0x" Format("{:02X}", a) hex)

WheelVJoyDll() => A_ProgramFiles "\vJoy\" (A_PtrSize = 4 ? "x86" : "x64") "\vJoyInterface.dll"

WheelIdleStatus() => "Wheel is off   ·   " (FileExist(WheelVJoyDll()) ? "vJoy found (exact 1:1 steering)" : "vJoy NOT found (will use A / D keys)")

WheelToggle(*) {
    if WhOn
        WheelStop()
    else
        WheelStart()
    SaveSettings()
    HubRefresh()
}

WheelDefaultPos(&x, &y) {
    x := A_ScreenWidth // 2 - WhSize // 2
    y := A_ScreenHeight - WhSize - 80
}

WheelStart() {
    global WhOn, WhGui, WhHwnd, WhAngle, WhDrawn, WhDrag, WhLastVal
    if WhOn
        return
    GdipStart()
    WheelVJoyOpen()
    WheelDefaultPos(&x, &y)
    if IsInteger(WhX) && IsInteger(WhY) && OnScreen(WhX, WhY)
        x := WhX, y := WhY
    WhGui := Gui("-Caption +AlwaysOnTop +ToolWindow -DPIScale +E0x80000 +E0x08000000")   ; layered, never steals focus
    WhGui.Show("NA x" x " y" y " w" WhSize " h" WhSize)
    WhHwnd := WhGui.Hwnd
    CaptureHide(WhHwnd)
    WhOn := true, WhAngle := 0, WhDrawn := "", WhDrag := false, WhLastVal := -1
    OnMessage(0x201, WheelLDown)
    OnMessage(0x204, WheelRDown)
    OnMessage(0x232, WheelMoved)
    WheelDraw()
    SetTimer(WheelTick, 10)
    Toast("WHEEL ON", "Hold left-click on it and drag  ·  right-click drag = move", Clr.ok)
}

WheelStop() {
    global WhOn, WhGui, WhHwnd, WhStatus, WhDrag
    if !WhOn
        return
    SetTimer(WheelTick, 0)
    WhOn := false, WhDrag := false
    WheelSetKey("")
    WheelSteer(0, true)
    try OnMessage(0x201, WheelLDown, 0)
    try OnMessage(0x204, WheelRDown, 0)
    try OnMessage(0x232, WheelMoved, 0)
    try WhGui.Destroy()
    WhGui := 0, WhHwnd := 0
    WheelVJoyClose()
    if VJoyAuto()
        VJoyPower(false)                       ; no wheel, no virtual controller: Roblox and other games stop seeing a gamepad
    WhStatus := WheelIdleStatus()
}

; vJoy's virtual controller is only switched on while the wheel is on (needs admin; INI [Wheel] VJoyAuto=0 turns this off)
VJoyAuto() => A_IsAdmin && IniRead(INI, "Wheel", "VJoyAuto", "1") = "1" && FileExist(WheelVJoyDll())

VJoyPower(on, wait := false) {
    ps := "Get-PnpDevice | Where-Object { $_.FriendlyName -like '*vJoy*' } | " (on ? "Enable" : "Disable") "-PnpDevice -Confirm:$false -ErrorAction SilentlyContinue"
    pp := RunQuiet('powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "' ps '"', A_Temp)
    NxLog("vjoy: " (on ? "enable" : "disable") " requested" (pp ? "" : " (could not start powershell)"))
    if wait && pp
        ProcessWaitClose(pp, 12)
}

WheelVJoyOpen() {
    global WhVJoy, WhStatus
    static hMod := 0
    WhVJoy := false
    dll := WheelVJoyDll()
    if !FileExist(dll) {
        WhStatus := "vJoy NOT FOUND  -  using A / D keyboard fallback (install vJoy, then reboot)"
        return
    }
    auto := VJoyAuto()
    if auto
        VJoyPower(true, true)
    try {
        if !hMod
            hMod := DllCall("LoadLibrary", "Str", dll, "Ptr")
        if auto && hMod
            loop 24 {                                    ; the device needs a moment to appear after switching it on
                if DllCall("vJoyInterface\vJoyEnabled", "Int") && ((vs := DllCall("vJoyInterface\GetVJDStatus", "UInt", WhVJoyId, "Int")) = 0 || vs = 1)
                    break
                Sleep(250)
            }
        if hMod && DllCall("vJoyInterface\vJoyEnabled", "Int") {
            st := DllCall("vJoyInterface\GetVJDStatus", "UInt", WhVJoyId, "Int")     ; 0 = ours, 1 = free
            if (st = 0 || st = 1) && DllCall("vJoyInterface\AcquireVJD", "UInt", WhVJoyId, "Int") {
                DllCall("vJoyInterface\ResetVJD", "UInt", WhVJoyId)
                WhVJoy := true
                WhStatus := "vJoy FOUND  -  exact 1:1 analog steering active"
                return
            }
            WhStatus := "vJoy device " WhVJoyId " isn't usable  -  open 'Configure vJoy', enable device 1 with an X axis.  Using A / D for now"
            return
        }
    }
    WhStatus := "vJoy is installed but not enabled  -  using A / D keyboard fallback"
}

WheelVJoyClose() {
    global WhVJoy
    if WhVJoy {
        try DllCall("vJoyInterface\RelinquishVJD", "UInt", WhVJoyId)
        WhVJoy := false
    }
}

; ---- settings the hub page changes
WheelSetMode(m) {
    global WhMode, WhDrag, WhDrawn
    WhMode := m, WhDrag := false, WhDrawn := ""
    SaveSettings()
    WheelDraw()
    Toast("WHEEL: " (m = "radial" ? "RADIAL" : "SLIDE"), m = "radial" ? "Drag in a circle" : "Drag left / right", Clr.cyan)
    HubRefresh()
}

WheelFlipSpring() {
    global WhSpring
    WhSpring := !WhSpring
    SaveSettings()
    HubRefresh()
}

WheelSetLock(v) {
    global WhMax, WhAngle, WhDrawn
    v := Max(30, Min(1080, v))
    WhAngle := WhAngle * v / WhMax          ; keep the same steering amount
    WhMax := v, WhDrawn := ""
    SaveSettings()
    WheelDraw()
    Toast("STEERING LOCK", WhMax Chr(176) " each way  (" WhMax * 2 Chr(176) " total)", Clr.cyan)
    HubRefresh()
}

WheelSetSize(n) {
    global WhSize
    WhSize := n
    SaveSettings()
    if WhOn {
        WheelStop()
        WheelStart()
    }
    HubRefresh()
}

WheelResetPos() {
    global WhX, WhY
    WhX := "", WhY := ""
    SaveSettings()
    if WhOn {
        WheelDefaultPos(&x, &y)
        WinMove(x, y, , , "ahk_id " WhHwnd)
    }
    HubRefresh()
}

; ---- mouse on the wheel
WheelLDown(wParam, lParam, msg, hwnd) {
    global WhDrag, WhLastAng
    if !WhOn || hwnd != WhHwnd
        return
    MouseGetPos(&mx, &my)
    WinGetPos(&wx, &wy, , , "ahk_id " WhHwnd)
    dx := mx - (wx + WhSize / 2), dy := my - (wy + WhSize / 2)
    if WhMode = "slide" || Sqrt(dx * dx + dy * dy) <= WhSize / 2 {
        WhDrag := true
        WhLastAng := WheelMouseAngle(mx, my)
    }
}

WheelRDown(wParam, lParam, msg, hwnd) {
    if WhOn && hwnd = WhHwnd
        PostMessage(0xA1, 2, 0, , "ahk_id " WhHwnd)      ; drag the window to move it
}

WheelMoved(wParam, lParam, msg, hwnd) {
    global WhX, WhY
    if !WhOn || hwnd != WhHwnd
        return
    WinGetPos(&x, &y, , , "ahk_id " WhHwnd)
    WhX := x, WhY := y
    SaveSettings()
}

WheelMouseAngle(mx, my) {
    WinGetPos(&wx, &wy, , , "ahk_id " WhHwnd)
    dx := mx - (wx + WhSize / 2), dy := my - (wy + WhSize / 2)
    return DllCall("msvcrt\atan2", "Double", dy, "Double", dx, "CDecl Double") * 57.29577951
}

; ---- main loop (every 10 ms while the wheel is on)
WheelTick() {
    static lastTop := 0
    if WhHwnd && A_TickCount - lastTop > 1000
        KeepOnTop(WhHwnd), lastTop := A_TickCount
    global WhAngle, WhDrawn, WhDrag, WhLastAng, WhDrawnDrag
    if !WhOn
        return
    if WhDrag {
        if !GetKeyState("LButton", "P") {
            WhDrag := false
        } else {
            MouseGetPos(&mx, &my)
            if WhMode = "radial" {
                a := WheelMouseAngle(mx, my)
                d := a - WhLastAng
                d := (d > 180) ? d - 360 : (d < -180) ? d + 360 : d
                WhAngle += d
                WhLastAng := a
            } else {
                half := A_ScreenWidth / 2
                v := Max(-1, Min(1, (mx - half) / half))
                WhAngle := v * WhMax
            }
        }
    }
    if !WhDrag && WhSpring && WhAngle != 0 {
        if Abs(WhAngle) <= 15
            WhAngle := 0
        else
            WhAngle -= (WhAngle > 0) ? 15 : -15
    }
    WhAngle := Max(-WhMax, Min(WhMax, WhAngle))
    WheelSteer(WhAngle / WhMax)
    if WhAngle != WhDrawn || WhDrag != WhDrawnDrag {
        WheelDraw()
        WhDrawn := WhAngle, WhDrawnDrag := WhDrag
    }
}

; ---- steering output
WheelSteer(v, force := false) {
    global WhAcc, WhLastVal
    if WhVJoy {
        val := Max(1, Min(32768, Round(16384 + v * 16384)))   ; 1 = full left, 16384 = center, 32768 = full right
        if val != WhLastVal || force {
            WhLastVal := val
            try DllCall("vJoyInterface\SetAxis", "Int", val, "UInt", WhVJoyId, "UInt", 0x30)
        }
        return
    }
    ; keyboard fallback: |v| = 0.3 -> the key is held ~30% of the time
    mag := Abs(v), want := ""
    if mag >= 0.97 {
        want := (v > 0) ? "d" : "a"
    } else if mag > 0.02 {
        WhAcc += mag
        if WhAcc >= 1 {
            WhAcc -= 1
            want := (v > 0) ? "d" : "a"
        }
    } else {
        WhAcc := 0
    }
    WheelSetKey(want)
}

WheelSetKey(k) {
    global WhKeyHeld
    if k = WhKeyHeld
        return
    if WhKeyHeld != ""
        SendInput("{" (WhKeyHeld = "a" ? "sc01E" : "sc020") " up}")
    if k != ""
        SendInput("{" (k = "a" ? "sc01E" : "sc020") " down}")
    WhKeyHeld := k
}

; ---- drawing (GDI+, layered window with per-pixel alpha)
WheelDraw() {
    if !WhOn || !WhHwnd
        return
    w := WhSize
    hdc := DllCall("CreateCompatibleDC", "Ptr", 0, "Ptr")
    bi := Buffer(40, 0)
    NumPut("UInt", 40, bi, 0), NumPut("Int", w, bi, 4), NumPut("Int", -w, bi, 8)
    NumPut("UShort", 1, bi, 12), NumPut("UShort", 32, bi, 14)
    ppv := 0
    hbm := DllCall("CreateDIBSection", "Ptr", hdc, "Ptr", bi, "UInt", 0, "Ptr*", &ppv, "Ptr", 0, "UInt", 0, "Ptr")
    obm := DllCall("SelectObject", "Ptr", hdc, "Ptr", hbm, "Ptr")
    G := 0
    DllCall("gdiplus\GdipCreateFromHDC", "Ptr", hdc, "Ptr*", &G)
    DllCall("gdiplus\GdipSetSmoothingMode", "Ptr", G, "Int", 4)
    DllCall("gdiplus\GdipSetTextRenderingHint", "Ptr", G, "Int", 4)
    if WhMode = "slide"
        WheelDrawSlider(G, w)
    else
        WheelDrawWheel(G, w)
    DllCall("gdiplus\GdipDeleteGraphics", "Ptr", G)
    sz := Buffer(8, 0)
    NumPut("Int", w, sz, 0), NumPut("Int", w, sz, 4)
    src := Buffer(8, 0)
    bf := Buffer(4, 0)                              ; BLENDFUNCTION: AC_SRC_OVER, alpha 255, AC_SRC_ALPHA
    NumPut("UChar", 255, bf, 2), NumPut("UChar", 1, bf, 3)
    DllCall("UpdateLayeredWindow", "Ptr", WhHwnd, "Ptr", 0, "Ptr", 0, "Ptr", sz, "Ptr", hdc, "Ptr", src, "UInt", 0, "Ptr", bf, "UInt", 2)
    DllCall("SelectObject", "Ptr", hdc, "Ptr", obm)
    DllCall("DeleteObject", "Ptr", hbm)
    DllCall("DeleteDC", "Ptr", hdc)
}

WheelDrawWheel(G, w) {
    c := w / 2, r := c - 38
    full := Abs(WhAngle) >= WhMax
    accCol := full ? Clr.off : Clr.cyan
    acc := WhC(accCol)
    f := WhAngle / WhMax * 135                      ; steering shown as -135 .. +135 degrees on the gauge
    DllCall("gdiplus\GdipTranslateWorldTransform", "Ptr", G, "Float", c, "Float", c, "Int", 0)
    ; --- fixed part: soft shadow, disk, glow, gauge ring ---
    WhFill(G, WhC(Clr.bg, 0x66), c - 2)
    WhRing(G, WhC(Clr.bg, 0x40), r + 4, 44)
    if WhDrag
        WhRing(G, WhC(accCol, 0x28), c - 6, 10)
    WhRing(G, WhC(accCol, WhDrag ? 0xB0 : 0x50), c - 2, 1.5)
    loop 19 {                                       ; ticks every 15 degrees
        td := (A_Index - 10) * 15
        th := (td - 90) * 0.0174533
        major := (Mod(Abs(td), 45) = 0)
        r1 := c - 9, r2 := c - (major ? 20 : 15)
        lit := (f >= 0) ? (td >= 0 && td <= f) : (td <= 0 && td >= f)
        WhLine(G, lit ? WhC(accCol) : WhC(Clr.dim, major ? 0xC0 : 0x70), Cos(th) * r1, Sin(th) * r1, Cos(th) * r2, Sin(th) * r2, major ? 2.5 : 1.5)
    }
    if Abs(f) > 0.5 {                               ; glowing steering arc
        WhArc(G, WhC(accCol, 0x40), c - 5, 7, 270, f)
        WhArc(G, WhC(accCol), c - 5, 2.5, 270, f)
    }
    ; --- rotating wheel ---
    DllCall("gdiplus\GdipRotateWorldTransform", "Ptr", G, "Float", WhAngle, "Int", 0)
    hubR := r * 0.32
    for s in [[-r, 0, -hubR, 0], [r, 0, hubR, 0], [0, r, 0, hubR]] {
        WhLine(G, WhC(Clr.bg), s[1], s[2], s[3], s[4], 34)
        WhLine(G, WhC(Clr.panel2), s[1], s[2], s[3], s[4], 24)
        WhLine(G, WhC(Clr.hover), s[1], s[2], s[3], s[4], 14)
        WhLine(G, WhC(accCol, 0x66), s[1], s[2], s[3], s[4], 2)
    }
    WhRing(G, WhC(Clr.bg), r, 36)                   ; rim: dark edge, body, lighter core, accent line
    WhRing(G, WhC(Clr.panel2), r, 30)
    WhRing(G, WhC(Clr.hover), r, 22)
    WhRing(G, WhC(Clr.panel), r, 14)
    WhRing(G, WhC(accCol, 0x55), r - 14, 1.5)
    WhRing(G, WhC(accCol, 0x30), r + 14, 1.5)
    loop 48 {                                       ; grip stitches
        a := (A_Index - 1) * 7.5
        if a > 250 && a < 290
            continue
        ca := Cos(a * 0.0174533), sa := Sin(a * 0.0174533)
        WhLine(G, WhC(Clr.text, 0x1E), ca * (r - 11), sa * (r - 11), ca * (r + 11), sa * (r + 11), 2)
    }
    WhArc(G, WhC(accCol, 0x50), r, 36, 262, 16)     ; 12 o'clock marker with glow
    WhArc(G, acc, r, 28, 264, 12)
    WhArc(G, WhC("FFFFFF", 0x90), r, 3, 268, 4)
    WhFill(G, WhC(Clr.bg), hubR + 5)                ; hub
    WhFill(G, WhC(Clr.panel2), hubR)
    WhFill(G, WhC(Clr.panel), hubR - 6)
    WhRing(G, acc, hubR - 3, 2)
    WhText(G, "N", -hubR, -hubR, hubR * 2, hubR * 2, 15, WhC(accCol, 0xBB))
    ; --- fixed again: light sheen on the rim, readout ---
    DllCall("gdiplus\GdipResetWorldTransform", "Ptr", G)
    DllCall("gdiplus\GdipTranslateWorldTransform", "Ptr", G, "Float", c, "Float", c, "Int", 0)
    WhArc(G, WhC("FFFFFF", 0x22), r + 8, 3, 200, 62)
    WhArc(G, WhC("FFFFFF", 0x14), r - 8, 2, 205, 50)
    DllCall("gdiplus\GdipResetWorldTransform", "Ptr", G)
    deg := Round(Abs(WhAngle))
    txt := (deg = 0) ? "0" : (deg Chr(176) " " (WhAngle < 0 ? "L" : "R"))
    WhText(G, txt, 0, c - r * 0.6 - 16, w, 30, 18, full ? WhC(Clr.off) : WhC(Clr.text))
    WhText(G, "RADIAL", 0, c - r * 0.6 + 10, w, 16, 8, WhC(Clr.dim))
}

WheelDrawSlider(G, w) {
    c := w / 2, half := c - 36
    f := WhAngle / WhMax
    kx := f * half
    full := Abs(WhAngle) >= WhMax
    accCol := full ? Clr.off : Clr.cyan
    acc := WhC(accCol)
    WhRect(G, WhC(Clr.bg, WhDrag ? 0xB0 : 0x80), 4, c - 64, w - 8, 128)         ; panel (also the clickable area)
    WhFrame(G, WhC(accCol, WhDrag ? 0xB0 : 0x50), 4, c - 64, w - 8, 128, 1.5)
    DllCall("gdiplus\GdipTranslateWorldTransform", "Ptr", G, "Float", c, "Float", c + 14, "Int", 0)
    WhLine(G, WhC(Clr.bg, 0x88), -half - 2, 3, half + 2, 3, 24)
    WhLine(G, WhC(Clr.bg), -half, 0, half, 0, 22)
    WhLine(G, WhC(Clr.panel2), -half, 0, half, 0, 14)
    WhLine(G, WhC(Clr.hover), -half, 0, half, 0, 6)
    loop 9 {                                        ; ticks every 25%
        tx := (A_Index - 5) * half / 4
        big := (A_Index = 1 || A_Index = 5 || A_Index = 9)
        WhLine(G, WhC(Clr.text, big ? 0x90 : 0x40), tx, -19, tx, big ? -30 : -25, 2)
    }
    if Abs(kx) > 0.5 {                              ; filled part with glow
        WhLine(G, WhC(accCol, 0x40), 0, 0, kx, 0, 16)
        WhLine(G, acc, 0, 0, kx, 0, 6)
    }
    DllCall("gdiplus\GdipTranslateWorldTransform", "Ptr", G, "Float", kx, "Float", 0, "Int", 0)
    WhFill(G, WhC(accCol, WhDrag ? 0x40 : 0x20), 24)
    WhFill(G, WhC(Clr.bg), 19)
    WhFill(G, WhC(Clr.panel2), 16)
    WhRing(G, acc, 13, 3.5)
    WhFill(G, acc, 4)
    DllCall("gdiplus\GdipResetWorldTransform", "Ptr", G)
    deg := Round(Abs(WhAngle))
    txt := (deg = 0) ? "0" : (deg Chr(176) " " (WhAngle < 0 ? "L" : "R"))
    WhText(G, txt, 0, c - 56, w, 28, 18, full ? WhC(Clr.off) : WhC(Clr.text))
    WhText(G, "SLIDE", 0, c + 38, w, 16, 8, WhC(Clr.dim))
    WhText(G, "L", 14, c + 32, 20, 18, 11, WhC(Clr.dim))
    WhText(G, "R", w - 34, c + 32, 20, 18, 11, WhC(Clr.dim))
}

WhArc(G, argb, rad, width, start, sweep) {
    pen := 0
    DllCall("gdiplus\GdipCreatePen1", "UInt", argb, "Float", width, "Int", 2, "Ptr*", &pen)
    DllCall("gdiplus\GdipDrawArc", "Ptr", G, "Ptr", pen, "Float", -rad, "Float", -rad, "Float", rad * 2, "Float", rad * 2, "Float", start, "Float", sweep)
    DllCall("gdiplus\GdipDeletePen", "Ptr", pen)
}

WhRect(G, argb, x, y, w, h) {
    br := 0
    DllCall("gdiplus\GdipCreateSolidFill", "UInt", argb, "Ptr*", &br)
    DllCall("gdiplus\GdipFillRectangle", "Ptr", G, "Ptr", br, "Float", x, "Float", y, "Float", w, "Float", h)
    DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
}

WhFrame(G, argb, x, y, w, h, width) {
    pen := 0
    DllCall("gdiplus\GdipCreatePen1", "UInt", argb, "Float", width, "Int", 2, "Ptr*", &pen)
    DllCall("gdiplus\GdipDrawRectangle", "Ptr", G, "Ptr", pen, "Float", x, "Float", y, "Float", w, "Float", h)
    DllCall("gdiplus\GdipDeletePen", "Ptr", pen)
}

WhText(G, txt, x, y, w, h, size, argb) {
    fam := 0, font := 0, fmt := 0, br := 0
    DllCall("gdiplus\GdipCreateFontFamilyFromName", "WStr", "Bahnschrift", "Ptr", 0, "Ptr*", &fam)
    if !fam
        DllCall("gdiplus\GdipCreateFontFamilyFromName", "WStr", "Segoe UI", "Ptr", 0, "Ptr*", &fam)
    DllCall("gdiplus\GdipCreateFont", "Ptr", fam, "Float", size, "Int", 1, "Int", 2, "Ptr*", &font)
    DllCall("gdiplus\GdipCreateStringFormat", "Int", 0, "Int", 0, "Ptr*", &fmt)
    DllCall("gdiplus\GdipSetStringFormatAlign", "Ptr", fmt, "Int", 1)
    DllCall("gdiplus\GdipSetStringFormatLineAlign", "Ptr", fmt, "Int", 1)
    DllCall("gdiplus\GdipCreateSolidFill", "UInt", argb, "Ptr*", &br)
    rc := Buffer(16)
    NumPut("Float", x, rc, 0), NumPut("Float", y, rc, 4), NumPut("Float", w, rc, 8), NumPut("Float", h, rc, 12)
    DllCall("gdiplus\GdipDrawString", "Ptr", G, "WStr", txt, "Int", -1, "Ptr", font, "Ptr", rc, "Ptr", fmt, "Ptr", br)
    DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
    DllCall("gdiplus\GdipDeleteStringFormat", "Ptr", fmt)
    DllCall("gdiplus\GdipDeleteFont", "Ptr", font)
    DllCall("gdiplus\GdipDeleteFontFamily", "Ptr", fam)
}

WhFill(G, argb, rad) {
    br := 0
    DllCall("gdiplus\GdipCreateSolidFill", "UInt", argb, "Ptr*", &br)
    DllCall("gdiplus\GdipFillEllipse", "Ptr", G, "Ptr", br, "Float", -rad, "Float", -rad, "Float", rad * 2, "Float", rad * 2)
    DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
}

WhRing(G, argb, rad, width) {
    pen := 0
    DllCall("gdiplus\GdipCreatePen1", "UInt", argb, "Float", width, "Int", 2, "Ptr*", &pen)
    DllCall("gdiplus\GdipDrawEllipse", "Ptr", G, "Ptr", pen, "Float", -rad, "Float", -rad, "Float", rad * 2, "Float", rad * 2)
    DllCall("gdiplus\GdipDeletePen", "Ptr", pen)
}

WhLine(G, argb, x1, y1, x2, y2, width) {
    pen := 0
    DllCall("gdiplus\GdipCreatePen1", "UInt", argb, "Float", width, "Int", 2, "Ptr*", &pen)
    DllCall("gdiplus\GdipDrawLine", "Ptr", G, "Ptr", pen, "Float", x1, "Float", y1, "Float", x2, "Float", y2)
    DllCall("gdiplus\GdipDeletePen", "Ptr", pen)
}

; ---- hubR page
PageWheel() {
    global BuildPage := "wheel"
    Header("STEERING WHEEL", "Steer with your mouse: hold left-click on the on-screen wheel and drag. Made for BeamNG.")
    UI["whInfo"] := HRow(136, "Wheel on screen")
    MakeToggle("x730 y138 w140 h34", () => WhOn, WheelToggle)
    Section(188, "MODE")
    UI["whRad"] := Btn("x230 y206 w310 h36", "RADIAL  ·  DRAG IN A CIRCLE", (*) => WheelSetMode("radial"), Clr.dim)
    UI["whSli"] := Btn("x560 y206 w310 h36", "SLIDE  ·  DRAG LEFT / RIGHT", (*) => WheelSetMode("slide"), Clr.dim)
    HRow(250, "Springs back to center")
    MakeToggle("x730 y252 w140 h30", () => WhSpring, WheelFlipSpring)
    Section(294, "STEERING LOCK  (match your car)")
    Font(16, Clr.cyan, "Bahnschrift", "bold")
    UI["whLock"] := HAdd("Text", "x230 y312 w300 h30 0x200", "")
    Btn("x540 y310 w90 h32", "- 10", (*) => WheelSetLock(WhMax - 10), Clr.pink)
    Btn("x640 y310 w90 h32", "+ 10", (*) => WheelSetLock(WhMax + 10), Clr.pink)
    Btn("x740 y310 w130 h32", "RESET  270", (*) => WheelSetLock(270), Clr.dim)
    Section(358, "SIZE  ·  POSITION")
    Font(10, Clr.text)
    d := HAdd("DropDownList", "x230 y376 w200 r6", ["Small  (260)", "Medium  (320)", "Large  (360)", "Big  (440)", "Huge  (520)"])
    DarkDDL(d)
    d.OnEvent("Change", (ctl, *) => WheelSetSize([260, 320, 360, 440, 520][ctl.Value]))
    UI["whSize"] := d
    Btn("x440 y374 w200 h32", "RESET POSITION", (*) => WheelResetPos(), Clr.pink)
    Font(9, Clr.dim)
    HAdd("Text", "x650 y381 w220 h20 Right", "Right-click + drag = move it")
    HRow(414, "Hide from recordings (Medal / OBS)")
    MakeToggle("x730 y416 w140 h30", () => HideRec, FlipHideRec)
    Section(458, "STATUS")
    Font(10, Clr.cyan, "Consolas")
    UI["whStatus"] := HAdd("Text", "x230 y476 w640 h36", "")
    Font(8, Clr.text)
    HAdd("Text", "x230 y516 w640 h80",
        "•  Exact 1:1 needs vJoy (free): in BeamNG bind Steering to the vJoy X axis, Filter = Direct, Linearity 1.0, Deadzone 0, and turn OFF `"1:1 steering angle`".`n"
      . "•  No vJoy? It pulses the A / D keys instead (works, but BeamNG smooths it).`n"
      . "•  Set the lock to your car's own (270 = most road cars). Run BeamNG borderless or windowed so the wheel can draw over it.`n"
      . "•  Close the old beamng_mouse_wheel.ahk first, they'd fight over the same keys.")
    Font(8, Clr.dim)
    UI["whKeys"] := HAdd("Text", "x230 y600 w640 h18", "")
}

WheelRefresh() {
    UI["whInfo"].Text := "Key: " KeyLine("wheel")
    UI["whLock"].Text := WhMax Chr(176) " each way  (" WhMax * 2 Chr(176) " total)"
    UI["whRad"].SetFont("c" (WhMode = "radial" ? Clr.cyan : Clr.dim))
    UI["whSli"].SetFont("c" (WhMode = "slide" ? Clr.cyan : Clr.dim))
    UI["whStatus"].Text := WhOn ? WhStatus : WheelIdleStatus()
    UI["whKeys"].Text := "Mode: " KeyLine("wheel_mode") "     Lock +10: " KeyLine("wheel_up") "     Lock -10: " KeyLine("wheel_down") "     Lock 270: " KeyLine("wheel_reset")
    idx := 3
    for i, v in [260, 320, 360, 440, 520]
        if v = WhSize
            idx := i
    UI["whSize"].Value := idx
}


; ==== WEB HUB (new hub UI: nexus_web\ served by Python, shown in an Edge app window) ====
; NEXUS keeps doing all the work. The page only shows NEXUS's state and sends button presses back:
;   NEXUS --POST /api/state--> server.py <--GET-- page
;   page --POST /api/cmd--> server.py --WM_COPYDATA--> NEXUS (WebCmd)

global WebOn := true, WebPort := 47913, WebToken := "", WebPid := 0, WebPy := "", WebEdge := ""
global WebLaunching := false, WebLaunchTick := 0
global WebPage := "dashboard", WebStamp := 0, WebCapturing := "", WebQueue := [], WebLastPush := 0
global WebHist := Map("cpu", [], "gpu", [], "ram", [], "ping", []), WebPing := -1, WebPingSrc := "internet"
global WebProcs := [], WebHw := "", ClassicForce := false
global WEBDIR := A_ScriptDir "\nexus_web"
global WEBTITLE := "NEXUS // HUB"

WebLoadSettings() {
    global WebOn, WebToken
    WebOn := IniRead(INI, "Web", "On", "1") = "1"
    WebToken := IniRead(INI, "Web", "Token", "")
    if StrLen(WebToken) < 24 {
        WebToken := ""
        loop 32
            WebToken .= SubStr("0123456789abcdef", Random(1, 16), 1)
        IniWrite(WebToken, INI, "Web", "Token")
    }
}

WebUse() => WebPy != "" && WebEdge != "" && FileExist(WEBDIR "\server.py")

WebFindPython() {
    best := ""
    for root in [EnvGet("LOCALAPPDATA") "\Programs\Python", A_ProgramFiles, "C:\Python"] {
        loop files root "\Python3*", "D" {
            if FileExist(A_LoopFileFullPath "\pythonw.exe") && StrCompare(A_LoopFileName, best) > 0
                best := A_LoopFileName, bestPath := A_LoopFileFullPath "\pythonw.exe"
        }
    }
    if best != ""
        return bestPath
    for p in [A_WinDir "\pyw.exe", EnvGet("LOCALAPPDATA") "\Programs\Python\Launcher\pyw.exe"]
        if FileExist(p)
            return p
    return ""
}

; any Chromium browser can open the hub as its own app window: Edge, Chrome, Brave
WebFindEdge() {
    pf86 := EnvGet("ProgramFiles(x86)"), la := EnvGet("LOCALAPPDATA")
    for exe in ["chrome.exe", "msedge.exe", "brave.exe"] {
        for root in ["HKLM", "HKCU"] {
            try {
                p := Trim(RegRead(root "\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" exe), '"')
                if p != "" && FileExist(p)
                    return p
            }
        }
    }
    for p in [A_ProgramFiles "\Google\Chrome\Application\chrome.exe", pf86 "\Google\Chrome\Application\chrome.exe", la "\Google\Chrome\Application\chrome.exe"
        , A_ProgramFiles "\BraveSoftware\Brave-Browser\Application\brave.exe", la "\BraveSoftware\Brave-Browser\Application\brave.exe"
        , pf86 "\Microsoft\Edge\Application\msedge.exe", A_ProgramFiles "\Microsoft\Edge\Application\msedge.exe"]
        if FileExist(p)
            return p
    return ""
}

WebStart() {
    global WebPy, WebEdge
    WebLoadSettings()
    WebPy := WebFindPython(), WebEdge := WebFindEdge()
    OnMessage(0x4A, WebOnCopyData)
    NxLog("web hub: python=" WebPy "  browser=" WebEdge)
    if WebPy = ""
        Toast("HUB NEEDS PYTHON", "Couldn't find Python on this PC", Clr.off)
    else if WebEdge = ""
        Toast("HUB NEEDS A BROWSER", "Couldn't find Chrome, Brave or Edge", Clr.off)
    if !WebUse()
        return
    WebHwInfo()
    WebServer()
    SetTimer(WebTick, 1000)
    SetTimer(WebCropTick, 120)
}

WebServer() {
    global WebPid
    if WebPid && ProcessExist(WebPid)
        return
    try {
        Run('"' WebPy '" "' WEBDIR '\server.py" --port ' WebPort ' --hwnd ' A_ScriptHwnd ' --pid ' DllCall("GetCurrentProcessId")
            . ' --token ' WebToken, WEBDIR, "Hide", &pid)
        WebPid := pid
        NxLog("web hub: server pid " pid " (" WebPy ")")
    } catch as e {
        NxLog("web hub: server failed: " e.Message)
        WebPid := 0
    }
}

WebStop(reason := "") {
    if WebPid
        try ProcessClose(WebPid)
    if reason = "Reload" {
        WebRelease()                     ; hand Chrome back to Windows; the new NEXUS reopens it fresh
        return
    }
    if w := WebWin() {
        if WebHost
            WebHostClose()
        else
            try WinClose(w)
    }
}

WebHostClose() {
    ; let Chrome close itself first (destroying the frame under it breaks Chrome's drawing)
    if WebHost
        try DllCall("ShowWindow", "Ptr", WebHost.Hwnd, "Int", 0)
    if WebCh && DllCall("IsWindow", "Ptr", WebCh) {
        DllCall("PostMessageW", "Ptr", WebCh, "UInt", 0x10, "Ptr", 0, "Ptr", 0)   ; WM_CLOSE to Chrome inside the frame
        return                                    ; WebCropTick removes the frame once Chrome is gone
    }
    WebUnhost()
}

; put Chrome back as a normal window (used before a reload)
WebRelease() {
    if !WebHost || !WebCh || !DllCall("IsWindow", "Ptr", WebCh)
        return
    try {
        hr := Buffer(16)
        DllCall("GetWindowRect", "Ptr", WebHost.Hwnd, "Ptr", hr)
        x := NumGet(hr, 0, "Int"), y := NumGet(hr, 4, "Int"), ww := NumGet(hr, 8, "Int") - x, wh := NumGet(hr, 12, "Int") - y
        o := WebEdge4
        DllCall("SetParent", "Ptr", WebCh, "Ptr", 0, "Ptr")
        st := DllCall("GetWindowLongPtrW", "Ptr", WebCh, "Int", -16, "Ptr")
        DllCall("SetWindowLongPtrW", "Ptr", WebCh, "Int", -16, "Ptr", (st & ~0x40000000) | 0x80000000)
        DllCall("SetWindowPos", "Ptr", WebCh, "Ptr", 0, "Int", x - o.l, "Int", y - o.t, "Int", ww + o.l + o.r, "Int", wh + o.t + o.b, "UInt", 0x34)
    }
    WebUnhost()
}

WebWin() {
    global WebHost, WebCh
    if WebHost {
        if WebCh && DllCall("IsWindow", "Ptr", WebCh)
            return WebHost.Hwnd
        WebUnhost()
    }
    if WebEdge = ""
        return 0
    SplitPath(WebEdge, &exe)
    return WinExist(WEBTITLE " ahk_exe " exe)
}

; ---- show / hide the hub window
WebShow(pageName := "", boot := false) {
    global WebLaunching, WebLaunchTick
    WebServer()
    if w := WebWin() {
        WebLaunching := false
        WebFrameless(w)
        if !DllCall("IsWindowVisible", "Ptr", w)
            WinShow(w)
        if WinGetMinMax(w) = -1
            WinRestore(w)
        WinActivate(w)
        WebPush(true)
        return
    }
    ; Prevent two near-simultaneous calls from opening two app windows before the
    ; first browser window has finished creating itself.
    if WebLaunching && (A_TickCount - WebLaunchTick) < 12000
        return
    WebLaunching := true
    WebLaunchTick := A_TickCount
    if !WebWaitServer() {
        WebLaunching := false
        return
    }
    WebPush(true)
    url := "http://127.0.0.1:" WebPort "/?t=" WebToken (boot ? "&boot=1" : "") "#" (pageName != "" ? pageName : IniRead(INI, "Hub", "WebPage", "dashboard"))
    MonitorGetWorkArea(MonitorGetPrimary(), &l, &tp, &r, &b)
    w := Min(1440, r - l - 40), h := Min(900, b - tp - 40)
    x := l + (r - l - w) // 2, y := tp + (b - tp - h) // 2
    args := '--app="' url '" --user-data-dir="' EnvGet("LOCALAPPDATA") '\NEXUS\WebHub" --disable-sync --no-pings --window-size=' w ',' h
        . ' --window-position=' x ',' y ' --no-first-run --no-default-browser-check --disable-features=Translate'
        . ' --autoplay-policy=no-user-gesture-required --use-fake-ui-for-media-stream --disable-background-timer-throttling --disable-renderer-backgrounding'
    try {
        if A_IsAdmin
            ShellRun(WebEdge, args)          ; start Edge as a normal user even when NEXUS is admin
        else
            Run('"' WebEdge '" ' args)
    } catch as e {
        NxLog("web hub: edge failed: " e.Message)
        try Run('"' WebEdge '" ' args)
    }
    SetTimer(WebFocusNew, -400)
}

; wait (max ~3 s) until the server answers, so Edge never opens on an error page
WebWaitServer() {
    loop 15 {
        try {
            r := ComObject("WinHttp.WinHttpRequest.5.1")
            r.SetTimeouts(200, 200, 200, 300)
            r.Open("GET", "http://127.0.0.1:" WebPort "/api/ping", false)
            r.Send()
            if r.Status = 200
                return true
        }
        Sleep(200)
    }
    NxLog("web hub: server did not answer")
    return false
}

WebFocusNew() {
    global WebLaunching
    static tries := 0
    if w := WebWin() {
        WebLaunching := false
        tries := 0
        WebFrameless(w)
        try WinActivate(w)
        return
    }
    if ++tries < 20
        SetTimer(WebFocusNew, -250)
    else {
        tries := 0
        WebLaunching := false
    }
}

WebHide() {
    if w := WebWin()
        try WinHide(w)
}

; runs a program as the normal (not elevated) user, through Explorer
ShellRun(file, args := "", dir := "") {
    static VT_UI4 := 0x13, SWC_DESKTOP := ComValue(VT_UI4, 0x8)
    ComObject("Shell.Application").Windows.Item(SWC_DESKTOP).Document.Application.ShellExecute(file, args, dir, "open", 1)
}

; ---- receiving commands from the page
WebOnCopyData(wParam, lParam, msg, hwnd) {
    if NumGet(lParam, 0, "UPtr") != 0x4E58
        return
    size := NumGet(lParam, A_PtrSize, "UInt")
    ptr := NumGet(lParam, A_PtrSize * 2, "Ptr")
    if size > 200000
        return 0
    WebQueue.Push(StrGet(ptr, size, "UTF-8"))
    SetTimer(WebDrain, -1)
    return 1
}

WebDrain() {
    while WebQueue.Length {
        txt := WebQueue.RemoveAt(1)
        try {
            o := JsonParse(txt)
            if o is Map && o.Has("cmd")
                WebCmd(o)
        } catch as e {
            NxLog("web cmd error: " e.Message " in " SubStr(txt, 1, 200))
        }
    }
    WebPush(true)
}

WebArg(o, k, def := "") => o.Has(k) ? o[k] : def

WebCmd(o) {
    global WebPage, WebProcs
    c := o["cmd"], name := WebArg(o, "name"), v := WebArg(o, "value"), arg := WebArg(o, "arg")
    switch c {
        case "page":
            WebPage := name
            IniWrite(name, INI, "Hub", "WebPage")
            if name = "afk" || name = "lock"
                WebProcs := WebProcList()
            if name = "renamer"
                WebRenPreview()
        case "action":
            WebAction(WebArg(o, "id"))
        case "score":
            ScoreChange(name, Integer(v))
        case "score_reset":
            ScoreReset()
        case "lyr_overlay":
            LyrSetOn(!LyrOn)
        case "lyr_mode":
            LyrSetMode(name)
        case "toggle":
            WebToggle(name)
        case "set":
            WebSet(name, v)
        case "key":
            WebKey(WebArg(o, "op"), WebArg(o, "id"))
        case "snip":
            WebSnip(WebArg(o, "op"), Trim(WebArg(o, "trig")), WebArg(o, "text"))
        case "color_copy":
            CopySwatch(Integer(WebArg(o, "i", 0)))
        case "quit":
            ExitApp()
        case "win_drag":
            WebDragWin()
        case "win_resize":
            WebResizeWin(WebArg(o, "dir"))
        case "toast":
            Toast(WebArg(o, "title"), WebArg(o, "text"), Clr.ok)
        case "spotify_web":
            SpotifyWebToggle(WebArg(o, "open", 1) ? true : false)
        case "win_crop":
            WebSetInner(WebArg(o, "iw", 0), WebArg(o, "ih", 0))
        case "do":
            if RegExMatch(name, "^(gal|sort|deep|junk|ren|clean)_")
                WebDo2(name, o)
            else if RegExMatch(name, "^(desk|dc|x|brave|conv)_")
                WebDo3(name, o)
            else
                WebDo(name, arg)
    }
}

WebAction(id) {
    static hideFirst := Map("shot_region", 1, "shot_full", 1, "shot_window", 1, "shot_scroll", 1, "pin", 1, "ocr", 1, "color", 1
        , "ontop", 1, "trans_up", 1, "trans_down", 1, "trans_reset", 1, "lock", 1)
    a := ActionById(id)
    if !a
        return
    if hideFirst.Has(id) {
        WebHide()
        fn := RegExMatch(id, "^trans_") ? TransButton.Bind(id) : a.fn
        SetTimer(fn, -350)
    } else {
        fn := a.fn
        fn()
    }
}

WebToggle(name) {
    switch name {
        case "master": ToggleMaster()
        case "snippets": FlipSnippets()
        case "snipHide": FlipSnipHide()
        case "overlay": ToggleOverlay()
        case "afk": ToggleAfk()
        case "wheel": WheelToggle()
        case "sorter": ToggleSorter()
        case "hideRec": FlipHideRec()
        case "alwaysAdmin": FlipAlwaysAdmin()
        case "capSave": FlipCapSave()
        case "capEdit": FlipCapEdit()
        case "sess": FlipSess()
        case "sessFull": FlipSessFull()
        case "ghostTop": FlipGhost("top")
        case "afkIdle": FlipAfkOpt("idle")
        case "afkFocus": FlipAfkOpt("focus")
        case "wheelSpring": WheelFlipSpring()
        case "boot": FlipStart("boot")
        case "bootSound": FlipStart("sound")
        case "startHub": FlipStart("hub")
        case "clicks": FlipStart("clicks")
        case "winStartup": FlipStart("windows")
    }
}

WebSet(name, v) {
    switch name {
        case "ovOpacity": SetOvOpacity(Integer(v))
        case "ovCorner": SetCorner(v)
        case "afkTarget": SetAfkTarget(v)
        case "afkAction": SetAfkAction(v)
        case "afkInterval":
            if IsInteger(v) && v >= 10
                SetAfkInterval(Integer(v))
            else
                Toast("AT LEAST 10 SECONDS", "Anti-AFK interval", Clr.warn)
        case "ghostTarget": SetGhostTarget(v)
        case "wheelMode": WheelSetMode(v = "slide" ? "slide" : "radial")
        case "wheelLock": WheelSetLock(Integer(v))
        case "wheelSize": WheelSetSize(Integer(v))
        case "sessView": SetSessView(v)
        case "colorFmt":
            if v != ColorFmt
                FlipColorFmt()
        case "theme":
            if Themes.Has(v)
                SetTheme(v)
    }
}

WebKey(op, id) {
    global WebCapturing
    a := ActionById(id)
    if !a
        return
    switch op {
        case "flip":
            a.on := !a.on
        case "clear":
            a.key := ""
        case "default":
            for b in Actions
                if b != a && a.def != "" && b.key = a.def {
                    b.key := ""
                    ApplyHotkey(b)
                }
            a.key := a.def, a.on := true
        case "rebind":
            WebCapturing := id
            WebPush(true)
            k := CaptureKey()
            WebCapturing := ""
            if k = "" || k = "ESC"
                return
            for b in Actions
                if b != a && b.key = k {
                    b.key := ""
                    ApplyHotkey(b)
                    Toast("KEY MOVED", PrettyKey(k) " was taken from " b.name, Clr.warn)
                }
            a.key := k
        default:
            return
    }
    ApplyHotkey(a)
    SaveSettings()
    HubRefresh()
}

WebSnip(op, trig, text) {
    idx := 0
    for i, s in Snips
        if s.trig == trig
            idx := i
    switch op {
        case "delete":
            if !idx
                return
            Snips.RemoveAt(idx)
            Toast("SNIPPET DELETED", trig, Clr.off)
        case "flip":
            if !idx
                return
            Snips[idx].on := !Snips[idx].on
        case "save":
            text := StrReplace(text, "`r`n", "`n")
            if trig = ""
                return Toast("NEED A TRIGGER", "e.g.  `;mail", Clr.warn)
            if RegExMatch(trig, "\s")
                return Toast("NO SPACES", "Triggers can't contain spaces", Clr.warn)
            if StrLen(trig) > 40
                return Toast("TOO LONG", "Keep triggers under 40 characters", Clr.warn)
            if text = "" && idx                     ; hidden mode: empty box keeps the old text
                text := Snips[idx].text
            if text = ""
                return Toast("NEED SOME TEXT", "What should " trig " turn into?", Clr.warn)
            if idx {
                Snips[idx].text := text
                Toast("SNIPPET UPDATED", trig, Clr.ok)
            } else {
                Snips.Push({trig: trig, text: text, on: true})
                Toast("SNIPPET ADDED", trig, Clr.ok)
            }
        default:
            return
    }
    SaveSnips(), ApplySnips(), HubRefresh()
}

WebDo(name, arg) {
    global WebProcs, ClassicForce
    switch name {
        case "ov_move": OverlayMoveStart()
        case "ov_save": OverlayMoveSave()
        case "sess_reset": ResetSession()
        case "spot_open": SpotOpen()
        case "spot_lockpause": SpotLockSet(!SpotLockPause)
        case "stats_listen": StatsSet("listen", !LsOn)
        case "stats_input": StatsSet("input", !InOn)
        case "restart_admin": RestartAsAdmin()
        case "wheel_resetpos": WheelResetPos()
        case "ghost_unlock":
            if IsInteger(arg)
                GhostUnlock(Integer(arg), true)
            HubRefresh()
        case "ontop_off":
            if IsInteger(arg)
                UnpinTop(Integer(arg))
            HubRefresh()
        case "trans_off":
            if IsInteger(arg)
                TransReset(Integer(arg))
            HubRefresh()
        case "trans_reset_all": TransResetAll()
        case "pick_folder":
            if arg = "cap" || arg = "sort"
                PickFolder(arg)
        case "open_folder":
            if arg = "cap" && DirExist(CapFolder)
                Run('explorer.exe "' CapFolder '"')
        case "last_shot":
            WebHide()
            SetTimer(ShowLastShot, -250)
        case "afk_procs", "ghost_procs":
            WebProcs := WebProcList()
        case "hub_hide": WebHide()
        case "win_min":
            if w := WebWin()
                WinMinimize(w)
        case "win_max": WebMaxToggle()
        case "reload": Reload()
    }
}

; ---- state for the page
WebTick() {
    global WebPing, WebPingSrc
    static icmp := 0, ip := 0, n := 0, bg := 0
    w := WebWin()
    visible := w && DllCall("IsWindowVisible", "Ptr", w) && WinGetMinMax(w) != -1
    if !visible {
        if A_TickCount - WebLastPush > 5000
            WebPush()
        return
    }
    if !WinActive(w) && Mod(bg++, 3)                     ; hub open but not in front: update every 3 s
        return
    if !WebPid || !ProcessExist(WebPid)
        WebServer()
    WebSample("cpu", CpuLoad()), WebSample("ram", RamLoad()), WebSample("gpu", GpuLoad())
    if Mod(n++, 2) = 0 {                                 ; ping every 2 s
        if !icmp {
            DllCall("LoadLibrary", "Str", "iphlpapi", "Ptr")
            DllCall("LoadLibrary", "Str", "ws2_32", "Ptr")
            icmp := DllCall("iphlpapi\IcmpCreateFile", "Ptr")
            ip := DllCall("ws2_32\inet_addr", "AStr", "1.1.1.1", "UInt")
        }
        WebPing := IcmpPing(icmp, ip, 400), WebPingSrc := "1.1.1.1"
    }
    if WebPing >= 0
        WebSample("ping", WebPing)
    WebPush()
}

WebSample(k, v) {
    a := WebHist[k]
    a.Push(v)
    while a.Length > 120
        a.RemoveAt(1)
}

WebPush(force := false) {
    global WebStamp, WebLastPush
    static busy := false
    if busy || !WebUse()
        return
    busy := true
    WebStamp++
    WebLastPush := A_TickCount
    try {
        body := Jx(WebState())
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(300, 300, 500, 1500)
        r.Open("POST", "http://127.0.0.1:" WebPort "/api/state", false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.SetRequestHeader("Content-Type", "application/json")
        r.Send(body)
    } catch as e {
        static fails := 0
        if fails++ < 3
            NxLog("web push failed: " e.Message)
    }
    busy := false
}

WebHwInfo() {
    global WebHw
    cpu := "", gpu := "", ram := 0
    try cpu := Trim(RegRead("HKLM\HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString"))
    try {
        for v in ComObjGet("winmgmts:").ExecQuery("SELECT Name FROM Win32_VideoController") {
            n := v.Name
            if gpu = "" || RegExMatch(n, "i)nvidia|geforce|radeon|rtx|gtx|arc")
                gpu := n
        }
    }
    ms := Buffer(64, 0)
    NumPut("UInt", 64, ms)
    if DllCall("GlobalMemoryStatusEx", "Ptr", ms)
        ram := Round(NumGet(ms, 8, "Int64") / 1073741824)
    WebHw := {cpu: cpu, gpu: gpu, ram: ram}
}

WebProcList() {
    procs := Map(), list := []
    procs.CaseSense := "Off"
    for hwnd in WinGetList() {
        try {
            if WinGetTitle(hwnd) = "" || !(WinGetStyle(hwnd) & 0x10000000)
                continue
            p := WinGetProcessName(hwnd)
            if !SessSkip.Has(StrLower(p)) && !RegExMatch(p, "i)^(msedge|chrome|brave)\.exe$") && !procs.Has(p)
                procs[p] := 1, list.Push(p)
        }
    }
    for t in [AfkTarget, GhostTarget]
        if t != "" && !procs.Has(t)
            procs[t] := 1, list.Push(t)
    return list
}

WebColKey(c) => c = Clr.ok ? "ok" : c = Clr.off ? "off" : "dim"

WebState() {
    th := Themes.Has(ThemeName) ? Themes[ThemeName] : Themes["NEON"]
    thl := []
    for n in ThemeOrder {
        t := Themes[n]
        thl.Push(Map("name", n, "accent", t.cyan, "accent2", t.pink, "bg", t.bg, "panel", t.panel, "panel2", t.panel2, "hover", t.hover, "line", t.line))
    }
    acts := []
    for a in Actions {
        st := LaunchState(a.id), p := InStr(st[1], "   ·   ")
        acts.Push(Map("id", a.id, "name", a.name, "pretty", PrettyKey(a.key), "on", a.on ? 1 : 0
            , "state", p ? SubStr(st[1], 1, p - 1) : "", "stateCol", WebColKey(st[2])))
    }
    snOn := 0, sn := []
    for s in Snips {
        snOn += s.on
        sn.Push(Map("trig", s.trig, "text", SnipHide ? "" : s.text, "on", s.on ? 1 : 0))
    }
    hist := []
    loop Min(16, ColorHist.Length)
        hist.Push(ColorHist[A_Index])
    otl := [], trl := [], locked := []
    for hwnd in OnTop
        otl.Push(WebWinInfo(hwnd))
    for hwnd in TransSet
        trl.Push(WebWinInfo(hwnd))
    for hwnd, g in Ghosts
        locked.Push(WebWinInfo(hwnd))
    view := SessView, arr := SessTotals(view), tot := 0, sl := []
    for it in arr {
        tot += it.secs
        if A_Index <= 40
            sl.Push(Map("name", it.name, "secs", it.secs, "days", it.days, "last", it.last))
    }
    top := []
    for it in SessTotals("today")
        if A_Index <= 4
            top.Push(Map("name", it.name, "secs", it.secs))
    fps := -1
    if OvGui && OvCtl.Has("fps") && IsInteger(OvCtl["fps"].Text)
        fps := Integer(OvCtl["fps"].Text)
    wheelStat := WhOn ? WhStatus : WheelIdleStatus()
    return WebState3(WebState2(Map(
        "v", VERSION, "build", NX_BUILD, "stamp", WebStamp, "user", A_UserName, "admin", A_IsAdmin ? 1 : 0, "master", Master ? 1 : 0,
        "theme", Map("name", ThemeName, "accent", th.cyan, "accent2", th.pink, "bg", th.bg, "panel", th.panel, "panel2", th.panel2
            , "hover", th.hover, "line", th.line, "text", Clr.text, "dim", Clr.dim, "ok", Clr.ok, "off", Clr.off, "warn", Clr.warn),
        "themes", thl,
        "sys", Map("cpu", WebLast("cpu"), "gpu", WebLast("gpu"), "ram", WebLast("ram"), "ping", WebPing, "pingSrc", WebPingSrc
            , "cpuName", WebHw ? WebHw.cpu : "", "gpuName", WebHw ? WebHw.gpu : "", "ramGB", WebHw ? WebHw.ram : 0
            , "fps", fps, "app", OvApp.pid ? SessName(OvApp.exe) : ""),
        "hist", WebHist,
        "st", Map("overlay", OvOn ? 1 : 0, "afk", AfkOn ? 1 : 0, "wheel", WhOn ? 1 : 0, "sort", SortOn ? 1 : 0, "snippets", SnippetsOn ? 1 : 0
            , "snipCount", snOn, "pins", Pins.Count, "ghosts", Ghosts.Count, "trans", TransSet.Count, "today", SessTodayTotal(), "sessOn", SessOn ? 1 : 0),
        "actions", acts, "capturing", WebCapturing,
        "snips", Map("on", SnippetsOn ? 1 : 0, "hide", SnipHide ? 1 : 0, "list", sn),
        "cap", Map("save", CapSave ? 1 : 0, "edit", CapEdit ? 1 : 0, "folder", CapFolder),
        "colors", Map("fmt", ColorFmt, "hist", hist),
        "ov", Map("on", OvOn ? 1 : 0, "corner", OvCorner, "opacity", OvOpacity, "custom", OvX != "" ? 1 : 0, "moving", OvMoving ? 1 : 0
            , "alwaysAdmin", AlwaysAdmin ? 1 : 0, "hideRec", HideRec ? 1 : 0),
        "win", Map("ontop", otl, "trans", trl),
        "afk", Map("on", AfkOn ? 1 : 0, "target", AfkTarget, "interval", AfkInterval, "action", AfkAction, "actions", AfkActions
            , "idle", AfkIdleOnly ? 1 : 0, "focus", AfkFocus ? 1 : 0, "next", AfkOn ? AfkNextIn() : 0, "count", AfkCount, "procs", WebProcs),
        "sess", Map("on", SessOn ? 1 : 0, "full", SessFullOnly ? 1 : 0, "view", view, "total", tot, "list", sl, "top", top),
        "score", Map("c", ScoreC, "o", ScoreO),
        "lyr", Map("on", LyrOn ? 1 : 0, "mode", LyrMode),
        "ghost", Map("target", GhostTarget, "top", GhostTop ? 1 : 0, "locked", locked, "procs", WebProcs),
        "wheel", Map("on", WhOn ? 1 : 0, "mode", WhMode, "max", WhMax, "size", WhSize, "spring", WhSpring ? 1 : 0, "status", wheelStat, "vjoy", WhVJoy ? 1 : 0),
        "start", Map("boot", BootOn ? 1 : 0, "sound", BootSound ? 1 : 0, "hub", StartHub ? 1 : 0, "clicks", ClickSounds ? 1 : 0
            , "winStartup", FileExist(A_Startup "\NEXUS.lnk") ? 1 : 0, "web", WebOn ? 1 : 0),
        "files", Map("cap", CapFolder), "page", WebPage
    )))
}

WebLast(k) => WebHist[k].Length ? WebHist[k][WebHist[k].Length] : 0

WebWinInfo(hwnd) {
    exe := "", t := ""
    try exe := WinGetProcessName(hwnd)
    try t := WinGetTitle(hwnd)
    return Map("hwnd", hwnd, "exe", exe, "title", t)
}

; ---- JSON (small and strict enough for our own messages)
Jx(v) {
    if v is Map {
        out := ""
        for k, x in v
            out .= (out = "" ? "" : ",") JxStr(String(k)) ":" Jx(x)
        return "{" out "}"
    }
    if v is Array {
        out := ""
        for x in v
            out .= (out = "" ? "" : ",") Jx(IsSet(x) ? x : "")
        return "[" out "]"
    }
    if IsObject(v) {
        out := ""
        for k, x in v.OwnProps()
            out .= (out = "" ? "" : ",") JxStr(k) ":" Jx(x)
        return "{" out "}"
    }
    if v is Integer || v is Float
        return String(v)
    return JxStr(v)
}

JxStr(s) {
    s := String(s)
    out := '"'
    loop parse s {
        c := Ord(A_LoopField)
        if c = 34
            out .= '\"'
        else if c = 92
            out .= "\\"
        else if c < 32 || c > 126
            out .= c = 10 ? "\n" : c = 13 ? "\r" : c = 9 ? "\t" : Format("\u{:04x}", c)
        else
            out .= A_LoopField
    }
    return out '"'
}

JsonParse(s) {
    pos := 1
    v := JsonVal(s, &pos)
    return v
}

JsonWs(s, &pos) {
    while pos <= StrLen(s) && InStr(" `t`r`n", SubStr(s, pos, 1))
        pos++
}

JsonVal(s, &pos) {
    JsonWs(s, &pos)
    ch := SubStr(s, pos, 1)
    if ch = "{" {
        m := Map(), pos++
        JsonWs(s, &pos)
        if SubStr(s, pos, 1) = "}"
            return (pos++, m)
        loop {
            JsonWs(s, &pos)
            k := JsonVal(s, &pos)
            JsonWs(s, &pos)
            if SubStr(s, pos, 1) != ":"
                throw Error("json: expected :")
            pos++
            m[k] := JsonVal(s, &pos)
            JsonWs(s, &pos)
            ch := SubStr(s, pos++, 1)
            if ch = "}"
                return m
            if ch != ","
                throw Error("json: expected , or }")
        }
    }
    if ch = "[" {
        a := [], pos++
        JsonWs(s, &pos)
        if SubStr(s, pos, 1) = "]"
            return (pos++, a)
        loop {
            a.Push(JsonVal(s, &pos))
            JsonWs(s, &pos)
            ch := SubStr(s, pos++, 1)
            if ch = "]"
                return a
            if ch != ","
                throw Error("json: expected , or ]")
        }
    }
    if ch = '"' {
        out := "", pos++
        loop {
            c := SubStr(s, pos, 1)
            if c = ""
                throw Error("json: open string")
            if c = '"'
                return (pos++, out)
            if c = "\" {
                e := SubStr(s, pos + 1, 1)
                if e = "u" {
                    out .= Chr(Integer("0x" SubStr(s, pos + 2, 4)))
                    pos += 6
                    continue
                }
                out .= e = "n" ? "`n" : e = "r" ? "`r" : e = "t" ? "`t" : e = "b" ? "`b" : e = "f" ? "`f" : e
                pos += 2
                continue
            }
            out .= c, pos++
        }
    }
    if RegExMatch(s, "-?\d+(\.\d+)?([eE][+-]?\d+)?", &m, pos) && m.Pos = pos {
        pos += m.Len
        return m[1] = "" && !InStr(m[0], "e") && !InStr(m[0], "E") ? Integer(m[0]) : Float(m[0])
    }
    for w, val in Map("true", 1, "false", 0, "null", "") {
        if SubStr(s, pos, StrLen(w)) = w {
            pos += StrLen(w)
            return val
        }
    }
    throw Error("json: bad value at " pos)
}

; ==== WEB: GALLERY / AUTO-SORTER / RENAMER / CLEANER =========================

global WebDeep := Map("phase", "idle", "pct", 0, "l1", "", "l2", "")
global WebClean := Map("pct", 0, "now", "")
global WebRen := Map("filter", "", "pattern", "{name}", "start", 1, "pad", 2, "byDate", 0, "plan", [], "count", 0, "bad", 0)
global WebGalFilter := "all"

; mirrors DeepProgress for the web page
WebDeepNote(phase, st, dir, secs := 0) {
    d := WebDeep
    d["phase"] := phase
    if phase = "idle"
        d["pct"] := 0, d["l1"] := "Ready", d["l2"] := "Measures the folder first, then checks everything in it. Only Windows system folders are skipped."
    else if phase = "measure-fast"
        d["pct"] := -1, d["l1"] := "Measuring (fast) · " secs "s", d["l2"] := "Counting every subfolder with Windows' robocopy..."
    else if phase = "measure"
        d["pct"] := -1, d["l1"] := "Measuring · " st.files " files · " FormatBytes(st.total), d["l2"] := SubStr(dir, -90)
    else {
        d["pct"] := st.total ? Min(100, Floor(st.done * 100 / st.total)) : 100
        if phase = "check"
            d["l1"] := "Checked " FormatBytes(st.done) " of " FormatBytes(st.total) " · " st.checked " of " st.files " files · " st.found " junk"
                , d["l2"] := SubStr(dir, -90)
        else if phase = "done" {
            sk := ""
            for name in st.skipped
                sk .= (sk = "" ? "" : ", ") (name = "links" ? "folder shortcuts" : name)
            d["l1"] := "Done · checked " st.checked " files · " FormatBytes(st.done) " · " st.found " junk (" FormatBytes(st.foundBytes) ")"
            d["l2"] := "Skipped on purpose: " (sk = "" ? "nothing" : SubStr(sk, 1, 140))
        } else
            d["l1"] := "Stopped · checked " FormatBytes(st.done) " of " FormatBytes(st.total) " · " st.found " junk so far", d["l2"] := ""
    }
}

WebCleanNote(done, total, name, files) {
    pct := total ? Round(done * 100 / total) : 0
    if name != "" && files && total
        pct := Min(99, Round((done + 0.5) * 100 / total))
    WebClean["pct"] := pct
    WebClean["now"] := name = "" ? "Scan complete" : "Scanning " name (files ? " · " files " files" : "") "..."
}

WebDo2(name, o) {
    global WebGalFilter, RenFolder, DeepFolder
    arg := WebArg(o, "arg"), list := WebArg(o, "list", [])
    switch name {
        ; ---- gallery
        case "gal_filter": WebGalFilter := arg
        case "gal_copy":
            if p := WebGalPath(arg)
                GalCopyImage(p)
        case "gal_path":
            if p := WebGalPath(arg) {
                A_Clipboard := p
                Toast("PATH COPIED", p, Clr.cyan)
            }
        case "gal_pin":
            if p := WebGalPath(arg) {
                WebHide()
                SetTimer(GalPin.Bind(p), -300)
            }
        case "gal_fav":
            if p := WebGalPath(arg)
                GalFav(p)
        case "gal_show":
            if p := WebGalPath(arg)
                Run('explorer.exe /select,"' p '"')
        case "gal_open":
            if p := WebGalPath(arg)
                Run('"' p '"')
        case "gal_delete":
            if p := WebGalPath(arg) {
                SplitPath(p, &fname)
                try FileRecycle(p)
                try IniDelete(INI, "Favorites", fname)
                Toast("DELETED", fname, Clr.off)
            }
        case "gal_rename":
            p := WebGalPath(arg), nn := Trim(WebArg(o, "value"))
            if !p || nn = "" || RegExMatch(nn, '[\\/:*?"<>|]')
                return Toast("BAD NAME", "Names can't contain \ / : * ? `" < > |", Clr.warn)
            SplitPath(p, &fname, &dir, &ext)
            newPath := dir "\" nn "." ext
            if FileExist(newPath)
                return Toast("NAME TAKEN", "A file with that name already exists", Clr.warn)
            try FileMove(p, newPath)
            catch
                return Toast("COULDN'T RENAME", fname, Clr.off)
            if GalIsFav(p) {
                IniDelete(INI, "Favorites", fname)
                IniWrite(1, INI, "Favorites", nn "." ext)
            }
        ; ---- auto-sorter
        case "sort_now": SortNow(true)
        case "sort_desktop": FlipSortDesktop()
        case "sort_junk": FlipJunk()
        case "deep_pick": DeepPickFolder()
        case "deep_scan": DeepScanClick()
        case "deep_stop": DeepStopClick()
        case "junk_delete":
            items := WebJunkItems(list)
            if items.Length
                JunkDelete(items)
        case "junk_keep":
            items := WebJunkItems(list)
            if items.Length
                JunkKeep(items)
        case "junk_show":
            if list.Length && FileExist(list[1])
                Run('explorer.exe /select,"' list[1] '"')
            else
                OpenFolder(JunkFolder())
        ; ---- renamer
        case "ren_pick":
            f := DirSelect("*" RenFolder, 3, "Folder to rename files in")
            if f != "" {
                RenFolder := f
                SaveSettings()
                WebRenPreview()
            }
        case "ren_opts":
            for k in ["filter", "pattern", "start", "pad", "byDate"]
                if o.Has(k)
                    WebRen[k] := o[k]
            WebRenPreview()
        case "ren_go":
            WebRenPreview()
            if !WebRen["plan"].Length
                return Toast("NO FILES", "Nothing in that folder matches the filter", Clr.dim)
            RenApply(RenFolder, WebRen["plan"])
            WebRenPreview()
        case "ren_undo":
            RenUndoLast(RenFolder)
            WebRenPreview()
        ; ---- cleaner
        case "clean_scan":
            if !CleanBusy
                SetTimer(CleanScanClick, -10)
        case "clean_stop": CleanStopClick()
        case "clean_item":
            if IsInteger(arg) && arg >= 1 && arg <= CleanItems.Length
                CleanItems[Integer(arg)].sel := !CleanItems[Integer(arg)].sel
        case "clean_run": CleanRun(false)
    }
}

WebGalPath(name) {
    name := StrReplace(StrReplace(name, "\"), "/")
    p := CapFolder "\" name
    return name != "" && FileExist(p) ? p : ""
}

WebJunkItems(paths) {
    want := Map(), out := []
    want.CaseSense := "Off"
    for p in paths
        want[p] := 1
    for it in JunkList()
        if want.Has(it.path)
            out.Push(it)
    return out
}

WebRenPreview() {
    pad := IsInteger(WebRen["pad"]) ? Max(1, Min(9, Integer(WebRen["pad"]))) : 1
    start := IsInteger(WebRen["start"]) ? Integer(WebRen["start"]) : 1
    pat := Trim(WebRen["pattern"]) = "" ? "{name}" : Trim(WebRen["pattern"])
    plan := RenBuild(RenFolder, Trim(WebRen["filter"]), pat, start, pad, WebRen["byDate"] ? true : false)
    bad := 0
    for it in plan
        bad += it.bad
    WebRen["plan"] := plan, WebRen["count"] := plan.Length, WebRen["bad"] := bad
}

; the extra state for these four pages (only built while that page is open)
WebState2(st) {
    switch WebPage {
        case "gallery":
            files := [], today := FormatTime(, "yyyyMMdd"), lines := ""
            if DirExist(CapFolder)
                loop files CapFolder "\*.*", "F"
                    if RegExMatch(A_LoopFileExt, "i)^(png|jpg|jpeg|bmp|gif)$")
                        lines .= A_LoopFileTimeModified "`t" A_LoopFileSize "`t" A_LoopFileName "`n"
            total := 0, favs := Map()
            favs.CaseSense := "Off"
            favTxt := ""
            try favTxt := IniRead(INI, "Favorites")
            for fl in StrSplit(favTxt, "`n")
                if p2 := InStr(fl, "=")
                    favs[SubStr(fl, 1, p2 - 1)] := 1
            for line in StrSplit(Sort(RTrim(lines, "`n"), "R"), "`n") {
                if line = ""
                    continue
                p := StrSplit(line, "`t", , 3)
                fav := favs.Has(p[3])
                if WebGalFilter = "today" && SubStr(p[1], 1, 8) != today
                    continue
                if WebGalFilter = "fav" && !fav
                    continue
                total++
                if files.Length < 400
                    files.Push(Map("name", p[3], "time", FormatTime(p[1], "yyyy-MM-dd HH:mm"), "size", FormatBytes(Integer(p[2])), "fav", fav ? 1 : 0))
            }
            st["gal"] := Map("filter", WebGalFilter, "folder", CapFolder, "files", files, "total", total)
        case "sorter":
            jl := JunkList(), items := [], bytes := 0
            for it in jl {
                bytes += it.size
                if items.Length < 500
                    items.Push(Map("name", it.name, "path", it.path, "reason", it.reason, "size", FormatBytes(it.size), "dir", it.dir ? 1 : 0, "deep", it.HasOwnProp("deep") ? 1 : 0))
            }
            lg := []
            for i, e in SortLog
                if i <= 6
                    lg.Push(Map("time", e.time, "name", e.name, "cat", e.cat))
            st["sort"] := Map("on", SortOn ? 1 : 0, "folder", SortFolder, "desktop", SortDesktop ? 1 : 0, "junkOn", JunkOn ? 1 : 0
                , "junk", items, "junkCount", jl.Length, "junkBytes", FormatBytes(bytes), "log", lg
                , "deepFolder", DeepFolder, "deepBusy", DeepBusy ? 1 : 0, "deep", WebDeep)
        case "renamer":
            if !WebRen["count"] && !WebRen["plan"].Length
                WebRenPreview()
            plan := []
            for i, it in WebRen["plan"]
                if i <= 300
                    plan.Push(Map("old", it.old, "new", it.new, "bad", it.bad ? 1 : 0))
            st["ren"] := Map("folder", RenFolder, "filter", WebRen["filter"], "pattern", WebRen["pattern"], "start", WebRen["start"]
                , "pad", WebRen["pad"], "byDate", WebRen["byDate"] ? 1 : 0, "plan", plan, "count", WebRen["count"], "bad", WebRen["bad"], "undo", RenUndo.Length)
        case "cleaner":
            items := [], total := 0, scanned := false
            for i, it in CleanItems {
                if it.size < 0
                    info := "not scanned"
                else {
                    scanned := true
                    p := (it.id = "recycle" || it.dirs) ? A_Temp : CleanPath(it)
                    info := (p = "" || !(it.id = "recycle" || DirExist(p))) ? "not found" : it.size = 0 ? "empty"
                        : it.dirs ? it.dirCount " folders · " FormatBytes(it.size) : FormatBytes(it.size) " · " it.count " files"
                    if it.sel && it.size > 0
                        total += it.size
                }
                items.Push(Map("name", it.name, "sel", it.sel ? 1 : 0, "info", info, "bytes", Max(0, it.size)))
            }
            st["clean"] := Map("items", items, "busy", CleanBusy ? 1 : 0, "pct", WebClean["pct"], "now", WebClean["now"]
                , "total", scanned ? FormatBytes(total) : "", "scanned", scanned ? 1 : 0)
    }
    return st
}

; ---- custom window frame: no Windows title bar, the page has its own buttons
WebFrameless(w) {
    try {
        if WinGetStyle(w) & 0xC00000 {
            WinSetStyle("-0xC00000", w)                  ; no caption (keeps the resize border)
            DllCall("SetWindowPos", "Ptr", w, "Ptr", 0, "Int", 0, "Int", 0, "Int", 0, "Int", 0, "UInt", 0x27)   ; redraw frame
        }
        DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", w, "UInt", 33, "Int*", 2, "UInt", 4)    ; rounded corners (Win11)
        DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", w, "UInt", 20, "Int*", 1, "UInt", 4)    ; dark frame
    }
}

global WebRestore := "", WebInner := [0, 0]

WebDragWin() {
    global WebRestore
    w := WebWin()
    if !w
        return
    CoordMode("Mouse", "Screen")
    MouseGetPos(&mx, &my)
    WinGetPos(&wx, &wy, &ww, &wh, w)
    if WebRestore != "" {                                   ; dragging a "maximized" hub: restore it under the mouse
        r := WebRestore, WebRestore := ""
        fx := (mx - wx) / Max(1, ww)
        wx := mx - Round(r.w * fx), wy := my - 20, ww := r.w, wh := r.h
        WinMove(wx, wy, ww, wh, w)
    }
    ox := mx - wx, oy := my - wy, lx := mx, ly := my
    while GetKeyState("LButton", "P") {
        MouseGetPos(&mx, &my)
        if mx != lx || my != ly
            WinMove(mx - ox, my - oy, , , w), lx := mx, ly := my
        Sleep(5)
    }
    ; dropped at the top edge of the screen = fill the screen
    MonitorGetWorkArea(WebMonAt(mx, my), &l, &tp, &r2, &b)
    if my <= tp + 2
        WebMaxToggle()
}

WebMonAt(x, y) {
    loop MonitorGetCount() {
        MonitorGet(A_Index, &l, &t, &r, &b)
        if x >= l && x < r && y >= t && y < b
            return A_Index
    }
    return MonitorGetPrimary()
}

; fills the work area (taskbar stays visible) or goes back to the old size
WebMaxToggle() {
    global WebRestore
    w := WebWin()
    if !w
        return
    if WebRestore != "" {
        r := WebRestore, WebRestore := ""
        return WinMove(r.x, r.y, r.w, r.h, w)
    }
    WinGetPos(&x, &y, &ww, &wh, w)
    WebRestore := {x: x, y: y, w: ww, h: wh}
    MonitorGetWorkArea(WebMonAt(x + ww // 2, y + wh // 2), &l, &tp, &r, &b)
    WinMove(l, tp, r - l, b - tp, w)
}


; ---- hide Chrome's own app title bar: clip the window to the page area only
; (Chrome draws that bar itself, so removing the Windows caption is not enough)
WebCropTick() {
    static said := "", fails := 0, lastBad := 0
    global WebCh
    if !WebFrameOn {                                ; frame turned off from the tray menu
        if WebHost
            WebUnhost()
        return
    }
    if WebHost {                                    ; already framed: keep Chrome lined up inside
        if !WebCh || !DllCall("IsWindow", "Ptr", WebCh)
            return WebUnhost()
        WebHostLayout()
        return
    }
    w := WebWin()
    if !w || !DllCall("IsWindowVisible", "Ptr", w) || WinGetMinMax(w) = -1
        return
    o := WebChromeEdges(w)
    if !o
        return
    if o.how != said
        NxLog("web hub: frame by " o.how " edges " o.l "," o.t "," o.r "," o.b), said := o.how
    if w = lastBad && fails >= 3                    ; Windows keeps refusing: leave it alone
        return
    if !WebAdopt(w, o)
        fails := w = lastBad ? fails + 1 : 1, lastBad := w
}

; how far the page sits inside Chrome's window on each side (bar + borders)
WebChromeEdges(w) {
    wr := Buffer(16)
    DllCall("GetWindowRect", "Ptr", w, "Ptr", wr)
    wl := NumGet(wr, 0, "Int"), wt := NumGet(wr, 4, "Int"), wrr := NumGet(wr, 8, "Int"), wb := NumGet(wr, 12, "Int")
    try {
        rw := DllCall("FindWindowEx", "Ptr", w, "Ptr", 0, "Str", "Chrome_RenderWidgetHostHWND", "Ptr", 0, "Ptr")
        if rw {
            cr := Buffer(16)
            DllCall("GetWindowRect", "Ptr", rw, "Ptr", cr)
            o := {l: NumGet(cr, 0, "Int") - wl, t: NumGet(cr, 4, "Int") - wt, r: wrr - NumGet(cr, 8, "Int"), b: wb - NumGet(cr, 12, "Int"), how: "child"}
            if wrr - wl - o.l - o.r >= 200 && wb - wt - o.t - o.b >= 150 && o.t >= 0 && o.l >= 0
                return o
        }
    }
    if WebInner[1] > 200 {                          ; fallback: the page reports its own size
        cw := Min(wrr - wl, WebInner[1]), ch := Min(wb - wt, WebInner[2])
        sx := (wrr - wl - cw) // 2
        t := Max(0, wb - wt - ch - sx)
        return {l: sx, t: t, r: wrr - wl - cw - sx, b: Max(0, wb - wt - ch - t), how: "page"}
    }
    return 0
}

global WebHost := 0, WebCh := 0, WebEdge4 := 0, WebFrameOn := IniRead(INI, "Hub", "NoChromeBar", "1") = "1"
global SpWebHwnd := 0, SpWebPid := 0, SpWebOrigStyle := 0, SpWebVisible := false, SpWebLaunching := false

; put Chrome inside NEXUS's own borderless window, with its title bar outside the edge
WebAdopt(w, o) {
    global WebHost, WebCh, WebEdge4, WebRestore
    WinGetPos(&x, &y, &ww, &wh, w)
    hx := x + o.l, hy := y + o.t, hw := ww - o.l - o.r, hh := wh - o.t - o.b
    ; Chrome is per-monitor DPI aware: the frame must match, or Windows refuses to nest it
    oldCtx := DllCall("SetThreadDpiAwarenessContext", "Ptr", -4, "Ptr")
    try DllCall("SetThreadDpiHostingBehavior", "Int", 1)
    g := Gui("-Caption -DPIScale", WEBTITLE)
    g.BackColor := Clr.bg
    g.MarginX := 0, g.MarginY := 0
    g.OnEvent("Size", (*) => WebHostLayout())
    g.OnEvent("Close", (*) => WebHostClose())
    g.Show("Hide x" hx " y" hy " w" hw " h" hh)
    st := WinGetStyle(w)
    WinSetStyle("+0x40000000 -0x80000000", w)        ; Chrome becomes a child window
    if !DllCall("SetParent", "Ptr", w, "Ptr", g.Hwnd, "Ptr") {
        err := A_LastError
        try WinSetStyle(st, w)
        g.Destroy()
        if oldCtx
            DllCall("SetThreadDpiAwarenessContext", "Ptr", oldCtx, "Ptr")
        NxLog("web hub: frame failed err=" err)
        return false
    }
    ; Set the task-switcher styles after SetParent, which can reset extended styles.
    WinSetExStyle("+0x40000 -0x80", g.Hwnd)       ; WS_EX_APPWINDOW, remove WS_EX_TOOLWINDOW
    DllCall("SetWindowPos", "Ptr", g.Hwnd, "Ptr", 0, "Int", 0, "Int", 0, "Int", 0, "Int", 0, "UInt", 0x27) ; apply extended styles
    if oldCtx
        DllCall("SetThreadDpiAwarenessContext", "Ptr", oldCtx, "Ptr")
    WebHost := g, WebCh := w, WebEdge4 := o
    try DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", g.Hwnd, "UInt", 33, "Int*", 2, "UInt", 4)   ; rounded corners
    try DllCall("dwmapi\DwmSetWindowAttribute", "Ptr", g.Hwnd, "UInt", 20, "Int*", 1, "UInt", 4)
    WebHostIcon()
    WebHostLayout()
    g.Show("x" hx " y" hy " w" hw " h" hh)
    WebHostFocus()
    OnMessage(0x6, WebHostActivate)
    SetTimer(WebHostNudge, -150)
    SetTimer(WebHostNudge, -900)
    NxLog("web hub: framed (no Chrome bar) " hw "x" hh)
    return true
}

SpotifyWebToggle(open := true) {
    global WebHost, WebCh, WebEdge, SpWebHwnd, SpWebPid, SpWebOrigStyle, SpWebVisible, SpWebLaunching
    if !WebHost || !WebCh || !WebEdge
        return Toast("NEXUS browser is not ready", "Open the hub first", Clr.warn)
    if !open {
        SpWebVisible := false
        if SpWebHwnd && DllCall("IsWindow", "Ptr", SpWebHwnd)
            DllCall("ShowWindow", "Ptr", SpWebHwnd, "Int", 0)
        DllCall("ShowWindow", "Ptr", WebCh, "Int", 5)
        WebHostFocus()
        return
    }
    if SpWebHwnd && DllCall("IsWindow", "Ptr", SpWebHwnd) {
        SpWebVisible := true
        DllCall("ShowWindow", "Ptr", WebCh, "Int", 0)
        SpotifyWebLayout()
        DllCall("ShowWindow", "Ptr", SpWebHwnd, "Int", 5)
        try WinActivate("ahk_id " SpWebHwnd)
        return
    }
    if SpWebLaunching
        return
    profile := EnvGet("LOCALAPPDATA") "\NEXUS\SpotifyWeb"
    DirCreate(profile)
    args := '--app="https://open.spotify.com/" --user-data-dir="' profile '" --disable-sync --no-first-run --no-default-browser-check --autoplay-policy=no-user-gesture-required'
    try Run('"' WebEdge '" ' args, , "Hide", &SpWebPid)
    catch as e {
        SpWebPid := 0
        return Toast("SPOTIFY WEB FAILED", e.Message, Clr.warn)
    }
    SpWebLaunching := true
    SetTimer(SpotifyWebAdopt, -350)
}

SpotifyWebAdopt() {
    global WebHost, WebCh, WebEdge, SpWebHwnd, SpWebPid, SpWebVisible, SpWebLaunching
    static tries := 0
    if !WebHost || !SpWebPid {
        SpWebLaunching := false
        tries := 0
        return
    }
    SplitPath(WebEdge, &exe)
    for h in WinGetList("ahk_exe " exe) {
        try {
            if WinGetPID(h) != SpWebPid
                continue
            SpWebHwnd := h
            DllCall("ShowWindow", "Ptr", h, "Int", 0)
            oldCtx := DllCall("SetThreadDpiAwarenessContext", "Ptr", -4, "Ptr")
            try DllCall("SetThreadDpiHostingBehavior", "Int", 1)
            SpWebOrigStyle := WinGetStyle(h)
            WinSetStyle("+0x40000000 -0x80C40000", h) ; child window without caption/border
            if !DllCall("SetParent", "Ptr", h, "Ptr", WebHost.Hwnd, "Ptr") {
                WinSetStyle(SpWebOrigStyle, h)
                SpWebOrigStyle := 0
                DllCall("ShowWindow", "Ptr", h, "Int", 5)
                if oldCtx
                    DllCall("SetThreadDpiAwarenessContext", "Ptr", oldCtx, "Ptr")
                SpWebHwnd := 0
                break
            }
            if oldCtx
                DllCall("SetThreadDpiAwarenessContext", "Ptr", oldCtx, "Ptr")
            SpWebVisible := true, SpWebLaunching := false, tries := 0
            DllCall("ShowWindow", "Ptr", WebCh, "Int", 0)
            SpotifyWebLayout()
            DllCall("ShowWindow", "Ptr", SpWebHwnd, "Int", 5)
            try WinActivate("ahk_id " SpWebHwnd)
            NxLog("spotify web: hosted browser window inside NEXUS")
            return
        } catch {
            ; the browser may still be creating its top-level window
        }
    }
    if ++tries < 30
        SetTimer(SpotifyWebAdopt, -300)
    else {
        tries := 0, SpWebLaunching := false
        Toast("SPOTIFY WEB NOT HOSTED", "Browser opened separately; use it normally and close it when done", Clr.warn)
    }
}

SpotifyWebLayout() {
    global WebHost, SpWebHwnd
    if !WebHost || !SpWebHwnd || !DllCall("IsWindow", "Ptr", SpWebHwnd)
        return
    rc := Buffer(16)
    DllCall("GetClientRect", "Ptr", WebHost.Hwnd, "Ptr", rc)
    w := NumGet(rc, 8, "Int"), h := NumGet(rc, 12, "Int")
    DllCall("SetWindowPos", "Ptr", SpWebHwnd, "Ptr", 0, "Int", 0, "Int", 0, "Int", w, "Int", h, "UInt", 0x14)
}

#HotIf SpWebVisible
^+F12::SpotifyWebToggle(false)
#HotIf
WebHostLayout() {
    global SpWebHwnd, SpWebVisible
    if !WebHost || !WebCh
        return
    rc := Buffer(16)
    DllCall("GetClientRect", "Ptr", WebHost.Hwnd, "Ptr", rc)
    cw := NumGet(rc, 8, "Int"), ch := NumGet(rc, 12, "Int")
    o := WebEdge4
    try {                                           ; edges can change (DPI, Chrome updates): measure again
        n := WebChromeEdges(WebCh)
        if n && n.how = "child"
            o := n
    }
    ; where Chrome sits now, relative to the frame
    wr := Buffer(16), hr := Buffer(16)
    DllCall("GetWindowRect", "Ptr", WebCh, "Ptr", wr), DllCall("GetWindowRect", "Ptr", WebHost.Hwnd, "Ptr", hr)
    nx := -o.l, ny := -o.t, nw := cw + o.l + o.r, nh := ch + o.t + o.b
    if NumGet(wr, 0, "Int") - NumGet(hr, 0, "Int") = nx && NumGet(wr, 4, "Int") - NumGet(hr, 4, "Int") = ny
        && NumGet(wr, 8, "Int") - NumGet(wr, 0, "Int") = nw && NumGet(wr, 12, "Int") - NumGet(wr, 4, "Int") = nh {
        if SpWebHwnd && SpWebVisible
            SpotifyWebLayout()
        return
    }
    DllCall("SetWindowPos", "Ptr", WebCh, "Ptr", 0, "Int", nx, "Int", ny, "Int", nw, "Int", nh, "UInt", 0x14)   ; no z-order, no activate
    if SpWebHwnd && SpWebVisible
        SpotifyWebLayout()
}

WebHostActivate(wp, lp, msg, hwnd) {
    if WebHost && hwnd = WebHost.Hwnd && (wp & 0xFFFF)
        SetTimer(WebHostFocus, -30), SetTimer(WebHostNudge, -60)
}

; give the keyboard to the page when the frame is activated
WebHostFocus() {
    if !WebCh
        return
    rw := DllCall("FindWindowEx", "Ptr", WebCh, "Ptr", 0, "Str", "Chrome_RenderWidgetHostHWND", "Ptr", 0, "Ptr")
    focusTo := rw ? rw : WebCh
    tid := DllCall("GetWindowThreadProcessId", "Ptr", focusTo, "Ptr", 0, "UInt"), me := DllCall("GetCurrentThreadId", "UInt")
    if DllCall("AttachThreadInput", "UInt", me, "UInt", tid, "Int", 1) {
        DllCall("SetFocus", "Ptr", focusTo)
        DllCall("AttachThreadInput", "UInt", me, "UInt", tid, "Int", 0)
    } else
        DllCall("PostMessageW", "Ptr", WebCh, "UInt", 0x6, "Ptr", 1, "Ptr", 0)    ; WM_ACTIVATE so Chrome focuses its page
}

WebHostIcon() {
    if WebHost && LogoIcon {
        DllCall("SendMessageW", "Ptr", WebHost.Hwnd, "UInt", 0x80, "Ptr", 0, "Ptr", LogoIcon)    ; small
        DllCall("SendMessageW", "Ptr", WebHost.Hwnd, "UInt", 0x80, "Ptr", 1, "Ptr", LogoIcon)    ; big (taskbar / Alt+Tab)
    }
}

WebUnhost() {
    global WebHost, WebCh, SpWebHwnd, SpWebOrigStyle, SpWebVisible, SpWebLaunching
    if SpWebHwnd && DllCall("IsWindow", "Ptr", SpWebHwnd) {
        DllCall("SetParent", "Ptr", SpWebHwnd, "Ptr", 0, "Ptr")
        if SpWebOrigStyle
            WinSetStyle(SpWebOrigStyle, SpWebHwnd)
        else {
            st := DllCall("GetWindowLongPtrW", "Ptr", SpWebHwnd, "Int", -16, "Ptr")
            DllCall("SetWindowLongPtrW", "Ptr", SpWebHwnd, "Int", -16, "Ptr", (st & ~0x40000000) | 0x80000000)
        }
        DllCall("ShowWindow", "Ptr", SpWebHwnd, "Int", 5)
    }
    SpWebHwnd := 0, SpWebOrigStyle := 0, SpWebVisible := false, SpWebLaunching := false
    g := WebHost, c := WebCh, WebHost := 0, WebCh := 0
    if c && DllCall("IsWindow", "Ptr", c) {      ; Chrome still alive: give it back to Windows before the frame goes
        DllCall("SetParent", "Ptr", c, "Ptr", 0, "Ptr")
        st := DllCall("GetWindowLongPtrW", "Ptr", c, "Int", -16, "Ptr")
        DllCall("SetWindowLongPtrW", "Ptr", c, "Int", -16, "Ptr", (st & ~0x40000000) | 0x80000000)
    }
    if g
        try g.Destroy()
}

; Chrome sometimes keeps an old (grey) picture after being moved into the frame: a size nudge makes it redraw
WebHostNudge() {
    if !WebHost || !WebCh
        return
    r := Buffer(16)
    DllCall("GetWindowRect", "Ptr", WebCh, "Ptr", r)
    w := NumGet(r, 8, "Int") - NumGet(r, 0, "Int"), h := NumGet(r, 12, "Int") - NumGet(r, 4, "Int")
    DllCall("SetWindowPos", "Ptr", WebCh, "Ptr", 0, "Int", 0, "Int", 0, "Int", w + 1, "Int", h + 1, "UInt", 0x16)  ; size only
    DllCall("SetWindowPos", "Ptr", WebCh, "Ptr", 0, "Int", 0, "Int", 0, "Int", w, "Int", h, "UInt", 0x16 | 0x20)   ; + frame changed
    DllCall("RedrawWindow", "Ptr", WebCh, "Ptr", 0, "Ptr", 0, "UInt", 0x485)   ; invalidate, erase, all children, update now
}

WebSetInner(iw, ih) {
    global WebInner
    try WebInner := [Integer(iw), Integer(ih)]
    WebCropTick()
}

; drag-resize from the page's edges (the window border is clipped away)
WebResizeWin(dir) {
    global WebRestore
    w := WebWin()
    if !w || dir = ""
        return
    WebRestore := ""
    CoordMode("Mouse", "Screen")
    MouseGetPos(&mx0, &my0)
    WinGetPos(&x0, &y0, &w0, &h0, w)
    minW := 900, minH := 560
    while GetKeyState("LButton", "P") {
        MouseGetPos(&mx, &my)
        dx := mx - mx0, dy := my - my0
        x := x0, y := y0, ww := w0, hh := h0
        if InStr(dir, "e")
            ww := Max(minW, w0 + dx)
        if InStr(dir, "s")
            hh := Max(minH, h0 + dy)
        if InStr(dir, "w")
            ww := Max(minW, w0 - dx), x := x0 + w0 - ww
        if InStr(dir, "n")
            hh := Max(minH, h0 - dy), y := y0 + h0 - hh
        WinMove(x, y, ww, hh, w)
        WebCropTick()
        Sleep(10)
    }
}


; ==== GFX: smooth, anti-aliased drawing for NEXUS's on-screen parts ==========
; Overlay, toasts, boot screen and the screenshot toolbar are drawn with GDI+ into
; per-pixel-alpha windows, in the same style as the web hub (dark glass cards, thin glowing borders).

global GxScale := A_ScreenDPI / 96
global GxIconFont := "Segoe MDL2 Assets"

GxC(hex, a := 255) => Integer("0x" Format("{:02X}", a) hex)

; ---- canvas: GxBegin -> draw on c.G -> GxShow(c, hwnd, alpha) -> GxEnd(c)
GxBegin(w, h) {
    GdipStart()
    hdc := DllCall("CreateCompatibleDC", "Ptr", 0, "Ptr")
    bi := Buffer(40, 0)
    NumPut("UInt", 40, bi, 0), NumPut("Int", w, bi, 4), NumPut("Int", -h, bi, 8)
    NumPut("UShort", 1, bi, 12), NumPut("UShort", 32, bi, 14)
    ppv := 0
    hbm := DllCall("CreateDIBSection", "Ptr", hdc, "Ptr", bi, "UInt", 0, "Ptr*", &ppv, "Ptr", 0, "UInt", 0, "Ptr")
    obm := DllCall("SelectObject", "Ptr", hdc, "Ptr", hbm, "Ptr")
    G := 0
    DllCall("gdiplus\GdipCreateFromHDC", "Ptr", hdc, "Ptr*", &G)
    DllCall("gdiplus\GdipSetSmoothingMode", "Ptr", G, "Int", 4)
    DllCall("gdiplus\GdipSetTextRenderingHint", "Ptr", G, "Int", 3)
    DllCall("gdiplus\GdipSetPixelOffsetMode", "Ptr", G, "Int", 4)
    return {hdc: hdc, hbm: hbm, obm: obm, G: G, w: w, h: h}
}

GxShow(c, hwnd, alpha := 255, x := "", y := "") {
    sz := Buffer(8, 0), src := Buffer(8, 0), bf := Buffer(4, 0)
    NumPut("Int", c.w, sz, 0), NumPut("Int", c.h, sz, 4)
    NumPut("UChar", Max(0, Min(255, Round(alpha))), bf, 2), NumPut("UChar", 1, bf, 3)
    pt := 0
    if x != "" {
        pt := Buffer(8, 0)
        NumPut("Int", x, pt, 0), NumPut("Int", y, pt, 4)
    }
    DllCall("UpdateLayeredWindow", "Ptr", hwnd, "Ptr", 0, "Ptr", pt, "Ptr", sz, "Ptr", c.hdc, "Ptr", src, "UInt", 0, "Ptr", bf, "UInt", 2)
}

GxEnd(c) {
    if !c
        return
    if c.G
        DllCall("gdiplus\GdipDeleteGraphics", "Ptr", c.G)
    DllCall("SelectObject", "Ptr", c.hdc, "Ptr", c.obm)
    DllCall("DeleteObject", "Ptr", c.hbm)
    DllCall("DeleteDC", "Ptr", c.hdc)
    c.G := 0
}

; ---- shapes
GxRPath(x, y, w, h, r) {
    path := 0
    DllCall("gdiplus\GdipCreatePath", "Int", 0, "Ptr*", &path)
    r := Max(0.5, Min(r, w / 2, h / 2)), d := r * 2
    DllCall("gdiplus\GdipAddPathArc", "Ptr", path, "Float", x, "Float", y, "Float", d, "Float", d, "Float", 180, "Float", 90)
    DllCall("gdiplus\GdipAddPathArc", "Ptr", path, "Float", x + w - d, "Float", y, "Float", d, "Float", d, "Float", 270, "Float", 90)
    DllCall("gdiplus\GdipAddPathArc", "Ptr", path, "Float", x + w - d, "Float", y + h - d, "Float", d, "Float", d, "Float", 0, "Float", 90)
    DllCall("gdiplus\GdipAddPathArc", "Ptr", path, "Float", x, "Float", y + h - d, "Float", d, "Float", d, "Float", 90, "Float", 90)
    DllCall("gdiplus\GdipClosePathFigure", "Ptr", path)
    return path
}

GxRRect(G, x, y, w, h, r, fill := 0, stroke := 0, sw := 1) {
    path := GxRPath(x, y, w, h, r)
    if fill {
        br := 0
        DllCall("gdiplus\GdipCreateSolidFill", "UInt", fill, "Ptr*", &br)
        DllCall("gdiplus\GdipFillPath", "Ptr", G, "Ptr", br, "Ptr", path)
        DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
    }
    if stroke {
        pen := 0
        DllCall("gdiplus\GdipCreatePen1", "UInt", stroke, "Float", sw, "Int", 2, "Ptr*", &pen)
        DllCall("gdiplus\GdipDrawPath", "Ptr", G, "Ptr", pen, "Ptr", path)
        DllCall("gdiplus\GdipDeletePen", "Ptr", pen)
    }
    DllCall("gdiplus\GdipDeletePath", "Ptr", path)
}

; rounded rect filled with a left->right (or top->bottom) gradient
GxRRectGrad(G, x, y, w, h, r, c1, c2, vertical := false) {
    path := GxRPath(x, y, w, h, r)
    p1 := Buffer(8), p2 := Buffer(8), br := 0
    NumPut("Float", x, p1, 0), NumPut("Float", y, p1, 4)
    NumPut("Float", vertical ? x : x + w + 1, p2, 0), NumPut("Float", vertical ? y + h + 1 : y, p2, 4)
    DllCall("gdiplus\GdipCreateLineBrush", "Ptr", p1, "Ptr", p2, "UInt", c1, "UInt", c2, "Int", 0, "Ptr*", &br)
    DllCall("gdiplus\GdipFillPath", "Ptr", G, "Ptr", br, "Ptr", path)
    DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
    DllCall("gdiplus\GdipDeletePath", "Ptr", path)
}

GxCircle(G, cx, cy, r, fill := 0, stroke := 0, sw := 1) {
    if fill {
        br := 0
        DllCall("gdiplus\GdipCreateSolidFill", "UInt", fill, "Ptr*", &br)
        DllCall("gdiplus\GdipFillEllipse", "Ptr", G, "Ptr", br, "Float", cx - r, "Float", cy - r, "Float", r * 2, "Float", r * 2)
        DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
    }
    if stroke {
        pen := 0
        DllCall("gdiplus\GdipCreatePen1", "UInt", stroke, "Float", sw, "Int", 2, "Ptr*", &pen)
        DllCall("gdiplus\GdipDrawEllipse", "Ptr", G, "Ptr", pen, "Float", cx - r, "Float", cy - r, "Float", r * 2, "Float", r * 2)
        DllCall("gdiplus\GdipDeletePen", "Ptr", pen)
    }
}

GxLine(G, argb, x1, y1, x2, y2, w := 1) {
    pen := 0
    DllCall("gdiplus\GdipCreatePen1", "UInt", argb, "Float", w, "Int", 2, "Ptr*", &pen)
    DllCall("gdiplus\GdipSetPenStartCap", "Ptr", pen, "Int", 2)
    DllCall("gdiplus\GdipSetPenEndCap", "Ptr", pen, "Int", 2)
    DllCall("gdiplus\GdipDrawLine", "Ptr", G, "Ptr", pen, "Float", x1, "Float", y1, "Float", x2, "Float", y2)
    DllCall("gdiplus\GdipDeletePen", "Ptr", pen)
}

; soft glow: a few wide, faint strokes around a rounded rect
GxGlow(G, x, y, w, h, r, hex, strength := 1) {
    loop 4 {
        i := 5 - A_Index
        GxRRect(G, x - i, y - i, w + i * 2, h + i * 2, r + i, 0, GxC(hex, Round((7 + A_Index * 5) * strength)), 1.5)
    }
}

; ---- text  (align: 0 left, 1 center, 2 right)
GxFont(face, size, style := 0) {
    static cache := Map()
    key := face "|" size "|" style
    if cache.Has(key)
        return cache[key]
    fam := 0
    for f in [face, "Segoe UI", "Arial"] {
        if !DllCall("gdiplus\GdipCreateFontFamilyFromName", "WStr", f, "Ptr", 0, "Ptr*", &fam) && fam
            break
        fam := 0
    }
    font := 0
    DllCall("gdiplus\GdipCreateFont", "Ptr", fam, "Float", size, "Int", style, "Int", 2, "Ptr*", &font)
    cache[key] := font
    return font
}

GxText(G, txt, x, y, w, h, size, argb, face := "Segoe UI", style := 0, align := 0, valign := 1) {
    static fmts := Map()
    k := align "|" valign
    if !fmts.Has(k) {
        fmt := 0
        DllCall("gdiplus\GdipCreateStringFormat", "Int", 0x1000, "Int", 0, "Ptr*", &fmt)   ; no wrap
        DllCall("gdiplus\GdipSetStringFormatAlign", "Ptr", fmt, "Int", align)
        DllCall("gdiplus\GdipSetStringFormatLineAlign", "Ptr", fmt, "Int", valign)
        DllCall("gdiplus\GdipSetStringFormatTrimming", "Ptr", fmt, "Int", 3)                 ; ellipsis
        fmts[k] := fmt
    }
    br := 0
    DllCall("gdiplus\GdipCreateSolidFill", "UInt", argb, "Ptr*", &br)
    rc := Buffer(16)
    NumPut("Float", x, rc, 0), NumPut("Float", y, rc, 4), NumPut("Float", w, rc, 8), NumPut("Float", h, rc, 12)
    DllCall("gdiplus\GdipDrawString", "Ptr", G, "WStr", String(txt), "Int", -1, "Ptr", GxFont(face, size, style), "Ptr", rc, "Ptr", fmts[k], "Ptr", br)
    DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
}

GxTextW(G, txt, size, face := "Segoe UI", style := 0) {
    rc := Buffer(16, 0), out := Buffer(16, 0)
    NumPut("Float", 10000, rc, 8), NumPut("Float", 1000, rc, 12)
    DllCall("gdiplus\GdipMeasureString", "Ptr", G, "WStr", String(txt), "Int", -1, "Ptr", GxFont(face, size, style), "Ptr", rc, "Ptr", 0, "Ptr", out, "Ptr", 0, "Ptr", 0)
    return NumGet(out, 8, "Float")
}

; line chart: values scaled into the box, smooth-ish line with a soft fill
GxSpark(G, vals, x, y, w, h, hex, top := 0) {
    n := vals.Length
    if n < 2
        return
    mx := top
    for v in vals
        mx := Max(mx, v)
    mx := Max(1, mx * 1.12)
    pts := Buffer(8 * (n + 2))
    loop n {
        px := x + (A_Index - 1) * w / (n - 1)
        py := y + h - Max(0, vals[A_Index]) / mx * h
        NumPut("Float", px, pts, (A_Index - 1) * 8), NumPut("Float", py, pts, (A_Index - 1) * 8 + 4)
    }
    NumPut("Float", x + w, pts, n * 8), NumPut("Float", y + h, pts, n * 8 + 4)
    NumPut("Float", x, pts, (n + 1) * 8), NumPut("Float", y + h, pts, (n + 1) * 8 + 4)
    p1 := Buffer(8), p2 := Buffer(8), br := 0
    NumPut("Float", x, p1, 0), NumPut("Float", y, p1, 4), NumPut("Float", x, p2, 0), NumPut("Float", y + h + 1, p2, 4)
    DllCall("gdiplus\GdipCreateLineBrush", "Ptr", p1, "Ptr", p2, "UInt", GxC(hex, 70), "UInt", GxC(hex, 0), "Int", 0, "Ptr*", &br)
    DllCall("gdiplus\GdipFillPolygon", "Ptr", G, "Ptr", br, "Ptr", pts, "Int", n + 2, "Int", 0)
    DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
    pen := 0
    DllCall("gdiplus\GdipCreatePen1", "UInt", GxC(hex), "Float", 1.6 * GxScale, "Int", 2, "Ptr*", &pen)
    DllCall("gdiplus\GdipSetPenLineJoin", "Ptr", pen, "Int", 2)
    DllCall("gdiplus\GdipDrawCurve2", "Ptr", G, "Ptr", pen, "Ptr", pts, "Int", n, "Float", 0.4)
    DllCall("gdiplus\GdipDeletePen", "Ptr", pen)
    lx := NumGet(pts, (n - 1) * 8, "Float"), ly := NumGet(pts, (n - 1) * 8 + 4, "Float")
    GxCircle(G, lx, ly, 4 * GxScale, GxC(hex, 60))
    GxCircle(G, lx, ly, 2.2 * GxScale, GxC(hex))
}

; a layered, click-through, never-focused window to draw into
GxWindow(clickThrough := true) {
    g := Gui("+AlwaysOnTop -Caption +ToolWindow -DPIScale +E0x80000 +E0x08000000" (clickThrough ? " +E0x20" : ""))
    g.Show("NA x-5000 y-5000 w1 h1")
    return g
}


; ==== 1V1 SCORE ==============================================================
global ScoreC := 0, ScoreO := 0

ScoreChange(who, delta) {
    global ScoreC, ScoreO
    if who = "c"
        ScoreC := Max(0, ScoreC + delta)
    else
        ScoreO := Max(0, ScoreO + delta)
    ScoreRefresh()
}

ScoreReset() {
    global ScoreC, ScoreO
    ScoreC := 0, ScoreO := 0
    ScoreRefresh()
}

; hotkey version: same change plus a small toast, so you can see it without the overlay
ScoreKey(who, delta) {
    if who = ""
        ScoreReset()
    else
        ScoreChange(who, delta)
    t := ScoreText()
    Toast("SCORE", t != "" ? t : "0 - 0", Clr.ok)
}

; leader on the left, ties keep C on the left, hidden at 0-0
ScoreText() {
    if ScoreC = 0 && ScoreO = 0
        return ""
    return ScoreO > ScoreC ? "O " ScoreO "-" ScoreC " C" : "C " ScoreC "-" ScoreO " O"
}

ScoreRefresh() {
    if OvGui
        OvCtl["score"].Text := ScoreText()
    OverlayDraw()
}

; ==== ON-SCREEN LYRICS (gaming overlay) =======================================
; One line in the overlay, in the empty space above the line under the FPS readout (the overlay keeps its
; shape). Each word turns bold as it is sung. LRCLIB only has timing per LINE, so the words are spread over
; the line by their length (an estimate, but it follows the song). Languages without spaces (Japanese,
; Chinese) go character by character.
; SPEEDS (milliseconds): change them here, or in nexus.ini under [Overlay] (the ini wins):
;   LyrFadeMs      fade from one line to the next (0 = instant)
;   LyrWordFadeMs  how long one word takes to go from dim to bold (0 = instant)
global LyrFadeMs := 300, LyrWordFadeMs := 200, LyrFrameMs := 40
global LyrOn := IniRead(INI, "Overlay", "LyrOn", "0") = "1"
global LyrMode := IniRead(INI, "Overlay", "LyrMode", "default")
global LyrShow := false, LyrCur := "", LyrOldCur := "", LyrT0 := 0
global LyrEl0 := 0, LyrElTick := 0, LyrPlaying := false, LyrSung := 3
LyrInit()
LyrInit() {
    global LyrFadeMs, LyrWordFadeMs, LyrMode
    v := IniRead(INI, "Overlay", "LyrFadeMs", "")
    if IsInteger(v)
        LyrFadeMs := Max(0, Integer(v))
    else
        IniWrite(LyrFadeMs, INI, "Overlay", "LyrFadeMs")            ; written once so it's easy to find
    v := IniRead(INI, "Overlay", "LyrWordFadeMs", "")
    if IsInteger(v)
        LyrWordFadeMs := Max(0, Integer(v))
    else
        IniWrite(LyrWordFadeMs, INI, "Overlay", "LyrWordFadeMs")
    if LyrMode != "romaji" && LyrMode != "translation"
        LyrMode := "default"
}

LyrReset() {                                                    ; forget what's on screen (no redraw)
    global LyrShow, LyrCur, LyrOldCur, LyrPlaying
    LyrShow := false, LyrCur := "", LyrOldCur := "", LyrPlaying := false
}

LyrSetOn(on) {
    global LyrOn
    LyrOn := on
    IniWrite(on ? 1 : 0, INI, "Overlay", "LyrOn")
    if !OvGui {
        Toast(on ? "OVERLAY LYRICS ON" : "OVERLAY LYRICS OFF", on ? "They show when the gaming overlay is on" : "", on ? Clr.ok : Clr.dim)
        return
    }
    if on
        SetTimer(LyrPoll, -10)
    else {
        SetTimer(LyrPoll, 0)
        LyrApply("")                                            ; fades out
    }
}

LyrSetMode(m) {
    global LyrMode
    if m != "default" && m != "romaji" && m != "translation"
        return
    LyrMode := m
    IniWrite(m, INI, "Overlay", "LyrMode")
    if OvGui && LyrOn
        SetTimer(LyrPoll, -10)
}

LyrPoll() {
    SetTimer(LyrPoll, 0)
    if !OvGui || !LyrOn
        return
    wait := 1000
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(300, 300, 800, 1500)
        r.Open("GET", "http://127.0.0.1:" WebPort "/api/spotify/overlay?mode=" LyrMode, false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.Send()
        if r.Status = 200 {
            j := JsonParse(r.ResponseText)
            LyrApply(j)
            ni := (j is Map && j.Has("next_in")) ? j["next_in"] : -1
            if ni >= 0 && ni < 1.0                              ; line changes soon: ask again right then
                wait := Max(30, Round(ni * 1000) + 40)
        } else
            LyrApply("")
    } catch {
        LyrApply("")                                            ; hub server not running / not answering
    }
    if OvGui && LyrOn
        SetTimer(LyrPoll, -wait)
}

LyrApply(j) {
    global LyrShow, LyrCur, LyrOldCur, LyrT0, LyrEl0, LyrElTick, LyrPlaying, LyrSung
    show := false, c := "", el := 0, span := 4, playing := false
    if j is Map && j.Has("show") && j["show"] {
        show := true
        c := j["cur"]
        el := j.Has("el") ? j["el"] : 0
        span := j.Has("span") ? j["span"] : 4
        playing := j.Has("playing") && j["playing"] ? true : false
    }
    LyrEl0 := el, LyrElTick := A_TickCount, LyrPlaying := playing     ; every poll re-syncs the word timing
    LyrSung := Max(0.8, Min(span * 0.85, 7))
    if show = LyrShow && c == LyrCur {
        if show && playing
            SetTimer(LyrAnim, LyrFrameMs)
        return
    }
    LyrOldCur := LyrCur                                          ; the old line fades out as the new one fades in
    LyrShow := show, LyrCur := c
    LyrT0 := A_TickCount
    OverlayDraw()
    SetTimer(LyrAnim, LyrFrameMs)
}

LyrElNow() => LyrEl0 + (LyrPlaying ? (A_TickCount - LyrElTick) / 1000 : 0)
LyrFading() => LyrFadeMs > 0 && LyrOldCur != "" && A_TickCount - LyrT0 < LyrFadeMs
LyrActive() => LyrShow || LyrFading()

; redraws about 25x a second while a line is fading or its words are still turning bold, then stops
LyrAnim() {
    OverlayDraw()
    if !LyrFading() && !(LyrShow && LyrPlaying && LyrElNow() < LyrSung + LyrWordFadeMs / 1000 + 0.1)
        SetTimer(LyrAnim, 0)
}

LyrFace(txt) => RegExMatch(txt, "[\x{3000}-\x{9FFF}\x{AC00}-\x{D7AF}\x{FF00}-\x{FFEF}]") ? "Yu Gothic UI" : "Segoe UI"

; text format without GDI+'s built-in side padding, so word widths add up exactly
LyrFmt() {
    static fmt := 0
    if fmt
        return fmt
    gen := 0
    DllCall("gdiplus\GdipStringFormatGetGenericTypographic", "Ptr*", &gen)
    DllCall("gdiplus\GdipCloneStringFormat", "Ptr", gen, "Ptr*", &fmt)
    DllCall("gdiplus\GdipSetStringFormatFlags", "Ptr", fmt, "Int", 0x800 | 0x1000 | 0x4000)   ; trailing spaces, no wrap, no clip
    DllCall("gdiplus\GdipSetStringFormatLineAlign", "Ptr", fmt, "Int", 1)
    return fmt
}

LyrW(G, txt, size, face, style) {
    rc := Buffer(16, 0), out := Buffer(16, 0)
    NumPut("Float", 10000, rc, 8), NumPut("Float", 1000, rc, 12)
    DllCall("gdiplus\GdipMeasureString", "Ptr", G, "WStr", txt, "Int", -1, "Ptr", GxFont(face, size, style), "Ptr", rc, "Ptr", LyrFmt(), "Ptr", out, "Ptr", 0, "Ptr", 0)
    return NumGet(out, 8, "Float")
}

LyrDraw(G, txt, x, y, h, size, argb, face, style) {
    br := 0
    DllCall("gdiplus\GdipCreateSolidFill", "UInt", argb, "Ptr*", &br)
    rc := Buffer(16)
    NumPut("Float", x, rc, 0), NumPut("Float", y, rc, 4), NumPut("Float", 2000, rc, 8), NumPut("Float", h, rc, 12)
    DllCall("gdiplus\GdipDrawString", "Ptr", G, "WStr", txt, "Int", -1, "Ptr", GxFont(face, size, style), "Ptr", rc, "Ptr", LyrFmt(), "Ptr", br)
    DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
}

; where each word goes (every word has a slot as wide as its BOLD form, so nothing jumps when it turns bold)
LyrLayout(G, text, wMax, size0, minSize) {
    static cache := Map()
    key := text "|" Round(wMax) "|" size0
    if cache.Has(key)
        return cache[key]
    if cache.Count > 40
        cache.Clear()
    face := LyrFace(text)
    spaced := InStr(text, " ") ? true : false
    words := []
    if spaced {
        for w in StrSplit(Trim(text), " ")
            if w != ""
                words.Push(w)
    } else {
        for ch in StrSplit(text)
            words.Push(ch)
    }
    if !words.Length
        words.Push("♪")
    size := size0, sep := 0, bw := [], total := 0
    loop 2 {
        sep := spaced ? LyrW(G, "a a", size, face, 1) - LyrW(G, "aa", size, face, 1) : 0
        bw := [], total := 0
        for w in words {
            bw.Push(LyrW(G, w, size, face, 1))
            total += bw[bw.Length]
        }
        total += sep * (words.Length - 1)
        if total <= wMax || size <= minSize
            break
        size := Max(minSize, Floor(size * wMax / total * 2) / 2)         ; too wide: shrink to fit
    }
    cut := false
    while total > wMax && words.Length > 1 {                      ; still too wide at the smallest size: drop the end
        total -= bw.Pop() + sep
        words.Pop()
        cut := true
    }
    if cut {
        words[words.Length] .= "…"
        old := bw[bw.Length]
        bw[bw.Length] := LyrW(G, words[words.Length], size, face, 1)
        total += bw[bw.Length] - old
    }
    xs := [], rw := [], st := [], pos := 0, cw := 0, wsum := 0
    for w in words
        wsum += StrLen(w)
    for i, w in words {
        xs.Push(pos), pos += bw[i] + sep
        rw.Push(LyrW(G, w, size, face, 0))
        st.Push(cw / wsum), cw += StrLen(w)
    }
    L := {face: face, size: size, words: words, bw: bw, rw: rw, x: xs, start: st, total: total}
    cache[key] := L
    return L
}

; one line, centered. el = seconds into the line (words before it are bold, the rest dim); alpha fades the whole line
LyrDrawLine(G, text, W, y, h, S, alpha, el, allDone := false) {
    if text = "" || alpha <= 0.01
        return
    pad := 13 * S
    L := LyrLayout(G, text, W - pad * 2, 14 * S, 8 * S)
    x0 := (W - L.total) / 2
    for i, w in L.words {
        if allDone
            k := 1
        else {
            t := el - L.start[i] * LyrSung
            k := LyrWordFadeMs > 0 ? Max(0, Min(1, t * 1000 / LyrWordFadeMs)) : (t >= 0 ? 1 : 0)
            k := k * k * (3 - 2 * k)                              ; smooth in and out
        }
        if k < 1
            LyrDraw(G, w, x0 + L.x[i] + (L.bw[i] - L.rw[i]) / 2, y, h, L.size, GxC(Clr.dim, Round(190 * (1 - k) * alpha)), L.face, 0)
        if k > 0
            LyrDraw(G, w, x0 + L.x[i], y, h, L.size, GxC(Clr.text, Round(255 * k * alpha)), L.face, 1)
    }
}

; ==== OVERLAY (drawn) =========================================================

; the overlay's labels are plain objects now (the old code still sets .Text / .SetFont on them)
class OvLabel {
    Text := ""
    Color := ""
    SetFont(opts, *) {
        if RegExMatch(opts, "c([0-9A-Fa-f]{6})", &m)
            this.Color := m[1]
    }
}

global OvW := 270, OvH := 236

OverlayBuild() {
    for k in ["app", "time", "fps", "avg", "ping", "pingSrc", "cpu", "gpu", "ram", "ses", "afk", "score"]
        OvCtl[k] := OvLabel()
    OvCtl["fps"].Text := "--", OvCtl["ping"].Text := "--", OvCtl["pingSrc"].Text := "PING"
    OvCtl["app"].Text := "NEXUS // LIVE", OvCtl["avg"].Text := "avg --"
    g := GxWindow(true)
    return g
}

OverlayDraw() {
    if !OvGui
        return
    ; compact card, big text
    S := GxScale, W := Round(OvW * S), H := Round(OvH * S)
    c := GxBegin(W, H), G := c.G
    pad := 13 * S, acc := Clr.cyan, rad := ThemeName = "ORBITAL" ? 4 * S : 14 * S
    ; card
    GxRRectGrad(G, 0.5, 0.5, W - 1, H - 1, rad, GxC(Clr.panel, 246), GxC(Clr.bg, 246), true)
    GxRRect(G, 0.5, 0.5, W - 1, H - 1, rad, 0, GxC(acc, 70), 1)
    GxLine(G, GxC(acc, 150), 18 * S, 1, W * 0.45, 1, 1.2)
    ; header: live dot + app, clock
    GxCircle(G, pad + 4 * S, 18 * S, 6 * S, GxC(Clr.ok, 40))
    GxCircle(G, pad + 4 * S, 18 * S, 3 * S, GxC(Clr.ok))
    app := RegExReplace(OvCtl["app"].Text, "^> ")
    GxText(G, app, pad + 14 * S, 7 * S, W - pad * 2 - 104 * S, 22 * S, 14 * S, GxC(Clr.dim), "Consolas", 1)
    GxText(G, OvCtl["time"].Text, W - pad - 90 * S, 7 * S, 90 * S, 22 * S, 14 * S, GxC(Clr.text, 225), "Consolas", 1, 2)
    ; FPS
    fcol := OvCtl["fps"].Color != "" ? OvCtl["fps"].Color : Clr.text
    GxText(G, OvCtl["fps"].Text, pad - 2 * S, 27 * S, 130 * S, 58 * S, 46 * S, GxC(fcol), "Segoe UI Variable Display", 1)
    fw := GxTextW(G, OvCtl["fps"].Text, 46 * S, "Segoe UI Variable Display", 1)
    GxText(G, "FPS", pad + fw + 1 * S, 38 * S, 50 * S, 20 * S, 14 * S, GxC(acc), "Consolas", 1)
    GxText(G, OvCtl["avg"].Text, pad + fw + 1 * S, 57 * S, 80 * S, 20 * S, 13 * S, GxC(Clr.dim), "Consolas", 1)
    ; ping pill
    pc := OvCtl["ping"].Color != "" ? OvCtl["ping"].Color : Clr.ok
    pw := 86 * S, px := W - pad - pw, py := 32 * S, pillRad := ThemeName = "ORBITAL" ? 4 * S : 11 * S
    GxRRect(G, px, py, pw, 48 * S, pillRad, GxC(Clr.panel2, 230), GxC(pc, 70), 1)
    GxText(G, OvCtl["ping"].Text, px + 7 * S, py + 4 * S, 48 * S, 40 * S, 25 * S, GxC(pc), "Segoe UI Variable Display", 1)
    GxText(G, "ms", px + 55 * S, py + 7 * S, 30 * S, 18 * S, 12 * S, GxC(Clr.dim), "Consolas", 1)
    GxText(G, OvCtl["pingSrc"].Text, px + 55 * S, py + 24 * S, 30 * S, 18 * S, 12 * S, GxC(pc, 210), "Consolas", 1)
    ; FPS history
    if LyrActive() {                                          ; lyrics take the graph's space, above the line
        fp := LyrFadeMs > 0 ? Min(1, (A_TickCount - LyrT0) / LyrFadeMs) : 1
        if fp < 1 && LyrOldCur != ""
            LyrDrawLine(G, LyrOldCur, W, 85 * S, 22 * S, S, 1 - fp, 0, true)
        LyrDrawLine(G, LyrCur, W, 85 * S, 22 * S, S, fp, LyrElNow())
        GxLine(G, GxC(Clr.line), pad, 109 * S, W - pad, 109 * S, 1)
    } else if FpsHist.Length >= 2
        GxSpark(G, FpsHist, pad, 88 * S, W - pad * 2, 22 * S, acc)
    else
        GxLine(G, GxC(Clr.line), pad, 109 * S, W - pad, 109 * S, 1)
    ; CPU / GPU / RAM bars
    y := 116 * S
    for k in ["cpu", "gpu", "ram"] {
        v := RegExMatch(OvCtl[k].Text, "(\d+)%\s*$", &m) ? Integer(m[1]) : 0
        col := OvCtl[k].Color != "" ? OvCtl[k].Color : acc
        GxText(G, StrUpper(k), pad, y, 42 * S, 20 * S, 14 * S, GxC(Clr.dim), "Consolas", 1)
        tmp := k = "cpu" ? CpuTemp : k = "gpu" ? GpuTemp : -1
        bx := pad + 42 * S, bw := W - pad * 2 - 42 * S - 52 * S - 46 * S
        GxRRect(G, bx, y + 7.5 * S, bw, 5 * S, 2.5 * S, GxC(Clr.panel2))
        if v > 0 {
            GxRRect(G, bx, y + 5.5 * S, Max(9 * S, bw * v / 100), 9 * S, 4.5 * S, GxC(col, 34))
            GxRRectGrad(G, bx, y + 7.5 * S, Max(5 * S, bw * v / 100), 5 * S, 2.5 * S, GxC(col, 150), GxC(col))
        }
        GxText(G, v "%", W - pad - 48 * S, y, 48 * S, 20 * S, 15 * S, GxC(Clr.text), "Consolas", 1, 2)
        if tmp > 0
            GxText(G, tmp "°", W - pad - 48 * S - 46 * S, y, 42 * S, 20 * S, 14 * S, GxC(TempColor(tmp)), "Consolas", 1, 2)
        else if k != "ram"
            GxText(G, "--°", W - pad - 48 * S - 46 * S, y, 42 * S, 20 * S, 14 * S, GxC(Clr.dim, 150), "Consolas", 1, 2)
        y += 21 * S
    }
    ; APM: key presses + clicks in the last 60 s (from the Keyboard & Mouse counter)
    apm := ApmNow()
    GxText(G, "APM", pad, y, 42 * S, 20 * S, 14 * S, GxC(Clr.dim), "Consolas", 1)
    bx := pad + 42 * S, bw := W - pad * 2 - 42 * S - 52 * S - 46 * S
    GxRRect(G, bx, y + 7.5 * S, bw, 5 * S, 2.5 * S, GxC(Clr.panel2))
    if apm > 0 {
        f := Min(1, apm / 300)                    ; full bar = 300 APM
        GxRRect(G, bx, y + 5.5 * S, Max(9 * S, bw * f), 9 * S, 4.5 * S, GxC(Clr.pink, 34))
        GxRRectGrad(G, bx, y + 7.5 * S, Max(5 * S, bw * f), 5 * S, 2.5 * S, GxC(Clr.pink, 150), GxC(Clr.pink))
    }
    GxText(G, InOn ? apm : "off", W - pad - 48 * S - 46 * S, y, 94 * S, 20 * S, 15 * S, GxC(InOn ? Clr.text : Clr.dim), "Consolas", 1, 2)
    ; footer: session + anti-afk
    GxLine(G, GxC(Clr.line), pad, 206 * S, W - pad, 206 * S, 1)
    ; footer: PC uptime (left), your own session timer (right), anti-AFK (middle, when on)
    if OvCtl["score"].Text != ""
        GxText(G, OvCtl["score"].Text, 0, 7 * S, W, 22 * S, 14 * S, GxC(Clr.cyan), "Consolas", 1, 1)
    GxText(G, OvCtl["ses"].Text, pad, 210 * S, 120 * S, 22 * S, 13 * S, GxC(Clr.pink), "Consolas", 1)
    GxText(G, "SES " FmtHMS(SesSecs()), W - pad - 120 * S, 210 * S, 120 * S, 22 * S, 13 * S, GxC(Clr.cyan), "Consolas", 1, 2)
    if OvCtl["afk"].Text != ""
        GxText(G, "AFK " RegExReplace(OvCtl["afk"].Text, "^.*next\s*"), 0, 210 * S, W, 22 * S, 12 * S, GxC(Clr.ok), "Consolas", 1, 1)
    alpha := OvMoving ? 255 : OvOpacity * 2.55
    GxShow(c, OvGui.Hwnd, alpha)
    GxEnd(c)
}


; ==== TOAST (drawn, slides in) ================================================

global ToastWin := "", ToastAnim := ""

ToastDraw(title, msg, accent) {
    S := GxScale, W := Round(360 * S), H := Round(74 * S)
    c := GxBegin(W + 20, H + 20), G := c.G           ; 10px margin for the glow
    x := 10, y := 10, rad := ThemeName = "ORBITAL" ? 4 * S : 14 * S
    GxGlow(G, x, y, W, H, rad, accent, 0.9)
    GxRRectGrad(G, x, y, W, H, rad, GxC(Clr.panel, 250), GxC(Clr.bg, 250), true)
    GxRRect(G, x + 0.5, y + 0.5, W - 1, H - 1, rad, 0, GxC(accent, 90), 1)
    ; icon bubble
    cx := x + 34 * S, cy := y + H / 2
    GxCircle(G, cx, cy, 17 * S, GxC(accent, 34))
    GxCircle(G, cx, cy, 17 * S, 0, GxC(accent, 120), 1)
    glyph := accent = Clr.ok ? Chr(0xE73E) : accent = Clr.off ? Chr(0xE711) : accent = Clr.warn ? Chr(0xE7BA) : Chr(0xE946)
    GxText(G, glyph, cx - 17 * S, cy - 17 * S, 34 * S, 34 * S, 12 * S, GxC(accent), GxIconFont, 0, 1)
    tx := x + 62 * S, tw := W - 62 * S - 14 * S
    GxText(G, title, tx, y + 14 * S, tw, 20 * S, 10.5 * S, GxC(Clr.text), "Segoe UI Variable Display", 1)
    GxText(G, msg, tx, y + 37 * S, tw, 20 * S, 9 * S, GxC(Clr.dim), "Segoe UI")
    return c
}

ToastShowAnim() {
    global ToastAnim
    a := ToastAnim
    if !a
        return
    t := A_TickCount - a.t0
    if t < 220 {                                     ; slide up + fade in
        p := t / 220, e := 1 - (1 - p) ** 3
        GxShow(a.c, a.g.Hwnd, 255 * e, a.x, a.y + Round(18 * (1 - e)))
    } else if t < 220 + a.hold {
        if !a.shown
            GxShow(a.c, a.g.Hwnd, 255, a.x, a.y), a.shown := true
    } else if t < 220 + a.hold + 260 {               ; fade out
        p := (t - 220 - a.hold) / 260
        GxShow(a.c, a.g.Hwnd, 255 * (1 - p), a.x, a.y + Round(6 * p))
    } else
        return ToastHide()
    SetTimer(ToastShowAnim, -12)
}


; ==== BOOT SCREEN (drawn, animated) ===========================================

BootScreen() {
    S := GxScale, W := Round(560 * S), H := Round(330 * S), M := 24, rad := ThemeName = "ORBITAL" ? 5 * S : 20 * S
    nKeys := 0
    for a in Actions
        nKeys += (a.on && a.key != "")
    lines := [["Core", "online"], ["Theme", ThemeName], ["Keybinds", nKeys " active"], ["Snippets", Snips.Length " loaded"]
        , ["Capture engine", "ready"], ["Text reader", FileExist(OCRPS1) ? "ready" : "missing"], ["Overlay", OvOn ? "on" : "standby"]
        , ["Steering wheel", "ready"], ["Session log", SessOn ? "recording" : "off"], ["Auto-sorter", SortOn ? "watching" : "standby"]]
    bwin := GxWindow(true)
    MonitorGetWorkArea(MonitorGetPrimary(), &l, &t, &r, &b)
    x := l + (r - l - W - M * 2) // 2, y := t + (b - t - H - M * 2) // 2
    if BootSound && FileExist(BOOTWAV)
        try SoundPlay(BOOTWAV)
    total := 1500, t0 := A_TickCount
    loop {
        el := A_TickCount - t0
        if el > total + 420
            break
        p := Min(1, el / total)
        fade := el < 220 ? el / 220 : el > total + 160 ? Max(0, 1 - (el - total - 160) / 260) : 1
        c := GxBegin(W + M * 2, H + M * 2), G := c.G
        cx := M, cy := M
        GxGlow(G, cx, cy, W, H, rad, Clr.cyan, 1.2)
        GxRRectGrad(G, cx, cy, W, H, rad, GxC(Clr.panel, 252), GxC(Clr.bg, 252), true)
        GxRRect(G, cx + 0.5, cy + 0.5, W - 1, H - 1, rad, 0, GxC(Clr.cyan, 80), 1)
        GxLine(G, GxC(Clr.cyan, 170), cx + 30 * S, cy + 1, cx + W * 0.42, cy + 1, 1.3)
        ; logo + title
        lx := cx + 34 * S, ly := cy + 34 * S, ls := 54 * S
        GxRRectGrad(G, lx, ly, ls, ls, (ThemeName = "ORBITAL" ? 5 : 14) * S, GxC(Clr.cyan), GxC(Clr.pink), false)
        GxText(G, Chr(0xE945), lx, ly, ls, ls, 22 * S, GxC(Clr.bg), GxIconFont, 0, 1, 1)
        word := SubStr("NEXUS", 1, Min(5, Floor(el / 55) + 1))
        GxText(G, word, lx + ls + 16 * S, ly - 6 * S, 300 * S, 40 * S, 25 * S, GxC(Clr.text), "Segoe UI Variable Display", 1)
        GxText(G, "CONTROL HUB  ·  v" VERSION "  ·  " A_ComputerName, lx + ls + 18 * S, ly + 32 * S, 360 * S, 16 * S, 7.5 * S, GxC(Clr.dim), "Cascadia Mono", 1)
        ; status lines, two columns
        shown := Floor(p * lines.Length + 0.4)
        for i, ln in lines {
            if i > shown
                break
            col := Mod(i - 1, 2), row := (i - 1) // 2
            tx := cx + 34 * S + col * 250 * S, ty := cy + 116 * S + row * 26 * S
            GxCircle(G, tx + 7 * S, ty + 9 * S, 7 * S, GxC(Clr.ok, 30))
            GxText(G, Chr(0xE73E), tx, ty + 2 * S, 14 * S, 14 * S, 7 * S, GxC(Clr.ok), GxIconFont, 0, 1, 1)
            GxText(G, ln[1], tx + 22 * S, ty, 120 * S, 18 * S, 9.5 * S, GxC(Clr.text), "Segoe UI")
            GxText(G, ln[2], tx + 120 * S, ty, 110 * S, 18 * S, 8 * S, GxC(Clr.cyan), "Cascadia Mono", 0, 2)
        }
        ; progress
        by := cy + H - 46 * S, bx := cx + 34 * S, bw := W - 68 * S
        GxRRect(G, bx, by, bw, 6 * S, 3 * S, GxC(Clr.panel2))
        if p > 0 {
            GxRRect(G, bx, by - 3 * S, Max(12 * S, bw * p), 12 * S, 6 * S, GxC(Clr.cyan, 30))
            GxRRectGrad(G, bx, by, Max(6 * S, bw * p), 6 * S, 3 * S, GxC(Clr.cyan), GxC(Clr.pink))
        }
        GxText(G, p >= 1 ? "SYSTEM ONLINE" : "BOOTING", bx, by + 12 * S, 200 * S, 16 * S, 7.5 * S, GxC(p >= 1 ? Clr.ok : Clr.dim), "Cascadia Mono", 1)
        GxText(G, Round(p * 100) "%", bx + bw - 80 * S, by + 12 * S, 80 * S, 16 * S, 7.5 * S, GxC(Clr.text), "Cascadia Mono", 1, 2)
        GxShow(c, bwin.Hwnd, 255 * fade, x, y)
        GxEnd(c)
        Sleep(15)
    }
    bwin.Destroy()
}


; ==== SCREENSHOT EDITOR: selection + toolbar (drawn) ==========================

; called by SnipRender after the dimmed screen and the bright selection are blitted
SnipDecor(dc, x, y, w, h) {
    G := 0
    DllCall("gdiplus\GdipCreateFromHDC", "Ptr", dc, "Ptr*", &G)
    DllCall("gdiplus\GdipSetSmoothingMode", "Ptr", G, "Int", 4)
    DllCall("gdiplus\GdipSetTextRenderingHint", "Ptr", G, "Int", 4)
    S := GxScale, acc := Clr.cyan
    GxRRect(G, x - 0.5, y - 0.5, w + 1, h + 1, 0.5, 0, GxC(acc, 210), 1)
    L := Min(18 * S, w / 2, h / 2), t := 3 * S
    for cn in [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]] {
        GxLine(G, GxC(acc), cn[1], cn[2], cn[1] + L * cn[3], cn[2], t)
        GxLine(G, GxC(acc), cn[1], cn[2], cn[1], cn[2] + L * cn[4], t)
    }
    txt := w " × " h
    tw := GxTextW(G, txt, 8.5 * S, "Cascadia Mono", 1) + 18 * S, th := 22 * S
    py := y - th - 8 * S
    if py < 4
        py := y + 8 * S
    GxRRect(G, x, py, tw, th, 7 * S, GxC(Clr.bg, 225), GxC(acc, 110), 1)
    GxText(G, txt, x, py, tw, th, 8.5 * S, GxC(Clr.text), "Cascadia Mono", 1, 1)
    DllCall("gdiplus\GdipDeleteGraphics", "Ptr", G)
}

; toolbar items: tools, colors, sizes, actions
global SnipBarHover := 0

SnipBarItems() {
    S := GxScale, it := [], x := 10 * S, bs := 36 * S, gap := 4 * S
    tools := [["select", 0xE7A8, "Select  1"], ["pen", 0xE70F, "Brush  2"], ["marker", 0xE7E6, "Marker  3"], ["eraser", 0xE75C, "Eraser  4"], ["box", 0xE739, "Box  5"], ["arrow", 0xE72A, "Arrow  6"]]
    for t in tools
        it.Push({k: "tool", v: t[1], g: Chr(t[2]), tip: t[3], x: x, w: bs}), x += bs + gap
    x += 10 * S
    for col in SnipColors
        it.Push({k: "color", v: col, x: x, w: 26 * S}), x += 26 * S + 2 * S
    x += 10 * S
    for z in [2, 4, 9]
        it.Push({k: "size", v: z, x: x, w: 30 * S}), x += 30 * S + 2 * S
    x += 10 * S
    for a in [["undo", 0xE7A7, "Undo  Ctrl+Z"], ["save", 0xE74E, "Save  Ctrl+S"], ["pin", 0xE718, "Pin"]]
        it.Push({k: "act", v: a[1], g: Chr(a[2]), tip: a[3], x: x, w: bs}), x += bs + gap
    it.Push({k: "act", v: "copy", g: Chr(0xE8C8), label: "Copy", x: x, w: 78 * S}), x += 78 * S + gap
    it.Push({k: "act", v: "close", g: Chr(0xE711), tip: "Cancel  Esc", x: x, w: bs}), x += bs
    return {items: it, w: Round(x + 10 * S), h: Round(56 * S)}
}

SnipBarDraw() {
    s := Snip
    if !s || !s.bar
        return
    sc := GxScale, L := SnipBarItems(), W := L.w, H := L.h, M := Round(12 * sc)
    c := GxBegin(W + M * 2, H + M * 2), G := c.G, rad := ThemeName = "ORBITAL" ? 4 * sc : 16 * sc, btnRad := ThemeName = "ORBITAL" ? 3 * sc : 10 * sc
    GxGlow(G, M, M, W, H, rad, Clr.cyan, 0.8)
    GxRRectGrad(G, M, M, W, H, rad, GxC(Clr.panel, 250), GxC(Clr.bg, 250), true)
    GxRRect(G, M + 0.5, M + 0.5, W - 1, H - 1, rad, 0, GxC(Clr.cyan, 80), 1)
    by := M + (H - 36 * sc) / 2, bh := 36 * sc, cy := M + H / 2
    prevK := ""
    for i, b in L.items {
        bx := M + b.x
        if prevK != "" && prevK != b.k && !(prevK = "act" && b.k = "act")
            GxLine(G, GxC(Clr.line), bx - 7 * sc, cy - 12 * sc, bx - 7 * sc, cy + 12 * sc, 1)
        prevK := b.k
        hov := (i = SnipBarHover)
        switch b.k {
            case "tool":
                on := s.tool = b.v
                if on
                    GxRRect(G, bx, by, b.w, bh, btnRad, GxC(Clr.cyan, 40), GxC(Clr.cyan, 150), 1)
                else if hov
                    GxRRect(G, bx, by, b.w, bh, btnRad, GxC(Clr.panel2))
                col := on ? (b.v = "select" || b.v = "eraser" ? Clr.cyan : s.color) : hov ? Clr.text : Clr.dim
                if on && col = "000000"
                    col := Clr.text
                GxText(G, b.g, bx, by, b.w, bh, 12 * sc, GxC(col), GxIconFont, 0, 1, 1)
            case "color":
                on := s.color = b.v
                if on
                    GxCircle(G, bx + b.w / 2, cy, 11 * sc, 0, GxC(b.v = "000000" ? Clr.text : b.v, 220), 1.6)
                GxCircle(G, bx + b.w / 2, cy, (on || hov ? 7.5 : 6.5) * sc, GxC(b.v), b.v = "000000" ? GxC(Clr.dim) : 0, 1)
            case "size":
                on := s.size = b.v
                if on || hov
                    GxRRect(G, bx, by + 3 * sc, b.w, bh - 6 * sc, 8 * sc, GxC(on ? Clr.cyan : Clr.text, on ? 36 : 14))
                GxCircle(G, bx + b.w / 2, cy, (1.5 + b.v * 0.55) * sc, GxC(on ? Clr.cyan : hov ? Clr.text : Clr.dim))
            case "act":
                if b.v = "copy" {
                    GxRRect(G, bx, by, b.w, bh, btnRad, GxC(Clr.cyan, hov ? 255 : 230))
                    GxText(G, b.g, bx + 10 * sc, by, 20 * sc, bh, 10.5 * sc, GxC(Clr.bg), GxIconFont, 0, 0, 1)
                    GxText(G, "Copy", bx + 32 * sc, by, b.w - 36 * sc, bh, 9.5 * sc, GxC(Clr.bg), "Segoe UI Variable Display", 1, 0, 1)
                } else {
                    if hov
                        GxRRect(G, bx, by, b.w, bh, btnRad, b.v = "close" ? GxC(Clr.off, 46) : GxC(Clr.panel2))
                    GxText(G, b.g, bx, by, b.w, bh, 11.5 * sc, GxC(b.v = "close" ? Clr.off : hov ? Clr.text : Clr.dim), GxIconFont, 0, 1, 1)
                }
        }
    }
    ; tooltip for the hovered button
    if SnipBarHover && L.items.Has(SnipBarHover) && L.items[SnipBarHover].HasOwnProp("tip")
        ToolTip(L.items[SnipBarHover].tip)
    else
        ToolTip()
    WinGetPos(&wx, &wy, , , "ahk_id " s.bar.Hwnd)
    GxShow(c, s.bar.Hwnd, 255)
    GxEnd(c)
}

SnipBarHit(lParam) {
    S := GxScale, M := Round(12 * S)
    x := (lParam & 0xFFFF) - M, y := ((lParam >> 16) & 0xFFFF) - M
    L := SnipBarItems()
    if y < 0 || y > L.h
        return 0
    for i, b in L.items
        if x >= b.x && x < b.x + b.w
            return i
    return 0
}

SnipBarDown(wParam, lParam, msg, hwnd) {
    if !Snip || !Snip.bar || hwnd != Snip.bar.Hwnd
        return
    i := SnipBarHit(lParam)
    if !i
        return 0
    b := SnipBarItems().items[i]
    UiClick()
    switch b.k {
        case "tool": SnipSetTool(b.v)
        case "color": SnipSetColor(b.v)
        case "size": SnipSetSize(b.v)
        case "act":
            ToolTip()
            fn := Map("undo", SnipUndo, "save", SnipToFile, "pin", SnipPin, "copy", SnipCopy, "close", SnipCancel)[b.v]
            SetTimer(fn, -1)
    }
    return 0
}

SnipBarMove(wParam, lParam, msg, hwnd) {
    global SnipBarHover
    if !Snip || !Snip.bar
        return
    if hwnd = Snip.bar.Hwnd {
        i := SnipBarHit(lParam)
        if i != SnipBarHover {
            SnipBarHover := i
            SnipBarDraw()
        }
        DllCall("SetCursor", "Ptr", DllCall("LoadCursor", "Ptr", 0, "Ptr", 32649, "Ptr"))    ; hand
    } else if SnipBarHover && hwnd = Snip.hwnd {
        SnipBarHover := 0
        SnipBarDraw()
    }
}


global LogoIcon := 0

; ==== NEXUS logo as the tray icon (sharp, in the theme's colours) ==============
TrayLogo() {
    global LogoIcon
    GdipStart()
    static last := 0
    sz := 64, bmp := 0, G := 0, hIcon := 0
    DllCall("gdiplus\GdipCreateBitmapFromScan0", "Int", sz, "Int", sz, "Int", 0, "Int", 0x26200A, "Ptr", 0, "Ptr*", &bmp)
    DllCall("gdiplus\GdipGetImageGraphicsContext", "Ptr", bmp, "Ptr*", &G)
    DllCall("gdiplus\GdipSetSmoothingMode", "Ptr", G, "Int", 4)
    DllCall("gdiplus\GdipSetPixelOffsetMode", "Ptr", G, "Int", 4)
    f := sz / 64                                           ; same drawing as the hub's logo (64x64 design)
    GxRRectGrad(G, 3 * f, 3 * f, 58 * f, 58 * f, 16 * f, GxC(Clr.cyan), GxC(Clr.pink), true)
    bg := GxC(Clr.bg)
    for seg in [[32, 32, 18, 20], [32, 32, 46, 20], [32, 32, 32, 47]]
        GxLine(G, bg, seg[1] * f, seg[2] * f, seg[3] * f, seg[4] * f, 4 * f)
    for c in [[18, 20, 5], [46, 20, 5], [32, 47, 5], [32, 32, 6.5]]
        GxCircle(G, c[1] * f, c[2] * f, c[3] * f, bg)
    DllCall("gdiplus\GdipCreateHICONFromBitmap", "Ptr", bmp, "Ptr*", &hIcon)
    DllCall("gdiplus\GdipDeleteGraphics", "Ptr", G)
    DllCall("gdiplus\GdipDisposeImage", "Ptr", bmp)
    if hIcon {
        LogoIcon := hIcon
        TraySetIcon("HICON:*" hIcon)
        WebHostIcon()
        if last
            DllCall("DestroyIcon", "Ptr", last)
        last := hIcon
    }
}

; ==== TEMPERATURES =============================================================
; GPU: NVIDIA's own driver library (nvml.dll). CPU: LibreHardwareMonitor / OpenHardwareMonitor
; when one of them is running (needed for real Ryzen temps), otherwise the Windows thermal zone.

global CpuTemp := -1, GpuTemp := -1, CpuTempSrc := ""

TempTick() {
    global CpuTemp, GpuTemp, CpuTempSrc
    hw := HwiRead()                                ; HWiNFO64 first (needs "Shared Memory Support" on)
    gn := TempGpu()                                ; the NVIDIA driver reads the real graphics card; HWiNFO is the fallback
    GpuTemp := gn > 0 ? gn : hw.Has("gpu") ? hw["gpu"] : -1
    if hw.Has("cpu")
        CpuTemp := hw["cpu"], CpuTempSrc := "HWiNFO64"
    else
        CpuTemp := TempCpu()
}

; HWiNFO64 shares its sensor readings in memory: Global\HWiNFO_SENS_SM2
HwiRead() {
    static failUntil := 0, said := false
    out := Map()
    if A_TickCount < failUntil
        return out
    h := DllCall("OpenFileMappingW", "UInt", 4, "Int", 0, "Str", "Global\HWiNFO_SENS_SM2", "Ptr")
    if !h {
        failUntil := A_TickCount + 15000
        return out
    }
    if p := DllCall("MapViewOfFile", "Ptr", h, "UInt", 4, "UInt", 0, "UInt", 0, "UPtr", 0, "Ptr") {
        if NumGet(p, 0, "UInt") = 0x53695748 {                  ; "HWiS"
            offS := NumGet(p, 20, "UInt"), szS := NumGet(p, 24, "UInt"), nS := NumGet(p, 28, "UInt")
            offR := NumGet(p, 32, "UInt"), szR := NumGet(p, 36, "UInt"), nR := NumGet(p, 40, "UInt")
            gBest := -1, gAny := -1                             ; a Ryzen's built-in graphics also reports "GPU Temperature": prefer the real card
            loop nR {
                e := p + offR + (A_Index - 1) * szR
                if NumGet(e, 0, "UInt") != 1                    ; 1 = temperature
                    continue
                lbl := StrGet(e + 12, 128, "UTF-8"), v := NumGet(e, 284, "Double")
                if !out.Has("cpu") && RegExMatch(lbl, "i)^(CPU \(Tctl/Tdie\)|CPU \(Tctl\)|CPU Package|CPU Die \(average\))$")
                    out["cpu"] := Round(v)
                if RegExMatch(lbl, "i)^GPU Temperature$") {
                    si := NumGet(e, 4, "UInt"), sname := ""
                    if si < nS
                        sname := StrGet(p + offS + si * szS + 8, 128, "UTF-8")
                    gAny := Max(gAny, Round(v))
                    if RegExMatch(sname, "i)NVIDIA|GeForce|GTX|RTX|Radeon RX|Arc ")
                        gBest := Max(gBest, Round(v))
                }
            }
            if gBest > 0 || gAny > 0
                out["gpu"] := gBest > 0 ? gBest : gAny
            if !said
                NxLog("temps: HWiNFO shared memory found, cpu=" (out.Has("cpu") ? out["cpu"] : "?") " gpu=" (out.Has("gpu") ? out["gpu"] : "?")), said := true
        }
        DllCall("UnmapViewOfFile", "Ptr", p)
    }
    DllCall("CloseHandle", "Ptr", h)
    return out
}

TempGpu() {
    static hDev := 0, ready := 0
    if ready = 0 {
        ready := -1
        for p in [A_WinDir "\System32\nvml.dll", A_ProgramFiles "\NVIDIA Corporation\NVSMI\nvml.dll"]
            if FileExist(p) && DllCall("LoadLibrary", "Str", p, "Ptr") {
                try {
                    if DllCall("nvml\nvmlInit_v2", "Int") = 0 && DllCall("nvml\nvmlDeviceGetHandleByIndex_v2", "UInt", 0, "Ptr*", &hDev, "Int") = 0
                        ready := 1
                }
                break
            }
        NxLog("temps: nvml " (ready = 1 ? "ok" : "not available"))
    }
    if ready != 1
        return -1
    t := 0
    try {
        if DllCall("nvml\nvmlDeviceGetTemperature", "Ptr", hDev, "Int", 0, "UInt*", &t, "Int") = 0
            return t
    }
    return -1
}

TempCpu() {
    global CpuTempSrc
    static hwmRetry := 0, zoneLast := "", zoneSame := 0, zoneBad := false
    if A_TickCount >= hwmRetry {
        for ns in ["LibreHardwareMonitor", "OpenHardwareMonitor"] {
            try {
                best := -1, any := -1
                for s in ComObjGet("winmgmts:\\.\root\" ns).ExecQuery("SELECT Name, Value, Identifier FROM Sensor WHERE SensorType='Temperature'") {
                    if !RegExMatch(s.Identifier, "i)cpu")
                        continue
                    v := Round(s.Value)
                    any := Max(any, v)
                    if RegExMatch(s.Name, "i)Tctl|Tdie|Package")
                        best := v
                }
                v := best >= 0 ? best : any
                if v > 0 {
                    CpuTempSrc := ns
                    return v
                }
            }
        }
        hwmRetry := A_TickCount + 30000              ; not running: look again in 30 s
    }
    if zoneBad
        return (CpuTempSrc := "", -1)
    try {
        hi := -1
        for z in ComObjGet("winmgmts:\\.\root\cimv2").ExecQuery("SELECT HighPrecisionTemperature FROM Win32_PerfFormattedData_Counters_ThermalZoneInformation")
            hi := Max(hi, Round(z.HighPrecisionTemperature / 10 - 273.15))
        if hi > 0 && hi < 120 {
            ; many desktop boards report a fixed fake value here: if it never moves, stop trusting it
            zoneSame := hi = zoneLast ? zoneSame + 1 : 0, zoneLast := hi
            if zoneSame > 45 {
                zoneBad := true
                NxLog("temps: thermal zone stuck at " hi ", ignoring it")
                return (CpuTempSrc := "", -1)
            }
            CpuTempSrc := "Windows thermal zone"
            return hi
        }
    }
    CpuTempSrc := ""
    return -1
}

TempColor(t) => t >= 85 ? Clr.off : t >= 72 ? Clr.warn : Clr.text



; ==== DESKTOP CLEANER ==========================================================
; One click: every loose file on the Desktop goes into "<Desktop>\<folder>\<type>".
; Shortcuts are left alone. The last clean can be undone.

global DeskFolder := "Desktop Files", DeskUndo := [], DeskLast := ""

DeskCat(ext) => ExtMap.Has(ext) ? ExtMap[ext] : "Other"

DeskPlan() {
    out := []
    if !DirExist(A_Desktop)
        return out
    loop files A_Desktop "\*", "F" {
        if InStr(A_LoopFileAttrib, "H") || InStr(A_LoopFileAttrib, "S")
            continue
        if RegExMatch(A_LoopFileExt, "i)^(lnk|url|ini)$")
            continue
        out.Push({name: A_LoopFileName, path: A_LoopFileFullPath, cat: DeskCat(A_LoopFileExt), size: A_LoopFileSize})
    }
    return out
}

DeskClean() {
    global DeskUndo, DeskLast
    plan := DeskPlan()
    if !plan.Length {
        DeskLast := "The desktop is already clean"
        return Toast("DESKTOP", "Nothing to clean", Clr.dim)
    }
    root := A_Desktop "\" DeskFolder
    moved := [], skipped := 0
    for f in plan {
        if !FileUnlocked(f.path) {
            skipped++
            continue
        }
        try {
            DirCreate(root "\" f.cat)
            target := UniquePath(root "\" f.cat "\" f.name)
            FileMove(f.path, target)
            moved.Push({from: f.path, to: target})
        } catch
            skipped++
    }
    DeskUndo := moved
    DeskLast := "Moved " moved.Length " file" (moved.Length = 1 ? "" : "s") " into " DeskFolder (skipped ? " · " skipped " in use, skipped" : "")
    Toast("DESKTOP CLEANED", DeskLast, Clr.ok)
    WebPush()
}

DeskUndoLast() {
    global DeskUndo, DeskLast
    if !DeskUndo.Length
        return
    back := 0
    for m in DeskUndo
        if FileExist(m.to) && !FileExist(m.from)
            try FileMove(m.to, m.from), back++
    ; remove the folders it made if they're empty now
    root := A_Desktop "\" DeskFolder
    loop files root "\*", "D"
        try DirDelete(A_LoopFileFullPath, false)
    try DirDelete(root, false)
    DeskUndo := []
    DeskLast := "Put " back " file" (back = 1 ? "" : "s") " back"
    Toast("DESKTOP", DeskLast, Clr.cyan)
    WebPush()
}

WebDo3(name, o) {
    global DeskFolder, TrTo
    arg := WebArg(o, "arg")
    switch name {
        case "desk_clean": DeskClean()
        case "desk_undo": DeskUndoLast()
        case "dc_send":                               ; arg = "1|<path or gallery name>" (1 = press Enter)
            parts := StrSplit(arg, "|", , 2)
            if parts.Length = 2 {
                f := parts[2]
                if !InStr(f, "\")
                    f := WebGalPath(f)
                if f != "" && RegExMatch(f, "i)\.(png|jpe?g|gif|bmp|webp|mp4|mov|webm|mkv|mp3|wav|ogg|m4a)$")
                    DiscordSend(f, parts[1] = "1")
            }
        case "x_open": OpenSafe(arg)
        case "x_ses_reset": SesReset()
        case "x_km_toggle": KmToggle()
        case "x_km_set": KmSet(arg)
        case "x_sb_reload": SbLoad()
        case "x_tts_unlock":
            ; make Windows' OneCore voices usable by SAPI 5 apps (copies their registry entries)
            if !A_IsAdmin
                return Toast("VOICES", "NEXUS needs to run as admin for this", Clr.off)
            src := "HKLM\SOFTWARE\Microsoft\Speech_OneCore\Voices\Tokens"
            for dst in ["HKLM\SOFTWARE\Microsoft\Speech\Voices\Tokens", "HKLM\SOFTWARE\WOW6432Node\Microsoft\Speech\Voices\Tokens"]
                try RunWait('reg.exe copy "' src '" "' dst '" /s /f /reg:64', , "Hide")
            Toast("VOICES UNLOCKED", "All Windows voices now work in NEXUS and other SAPI 5 apps", Clr.ok)
        case "x_sb_ptt": SbPttSet(arg = "down")
        case "x_sb_import":
            try picked := FileSelect("M3", , "Add sounds to the soundboard", "Audio (*.mp3; *.wav; *.ogg; *.m4a; *.opus; *.flac)")
            catch
                picked := []
            dir := A_ScriptDir "\nexus_web\data\sounds"
            DirCreate(dir)
            for f in picked {
                SplitPath(f, &fn)
                try FileCopy(f, UniquePath(dir "\" fn))
            }
            if WebUse()
                WebShow()
        case "x_qrread": SetTimer(QrRead, -150)
        case "x_translate": SetTimer(TranslateRegion, -150)
        case "x_trlang":
            if TrLangs().Has(arg)
                TrTo := arg, IniWrite(arg, INI, "Translate", "To")
        case "x_open_file":
            if FileExist(arg) && !InStr(FileExist(arg), "D") && !RegExMatch(arg, "i)\.(exe|bat|cmd|ps1|vbs|js|msi|lnk|scr|com|ahk|py)$")
                try ShellRun(arg)
        case "conv_pick":
            try picked := FileSelect("M3", , "Pick files to convert")
            catch
                picked := []
            for f in picked {
                have := false
                for x in ConvFiles
                    if x = f
                        have := true
                if !have
                    ConvFiles.Push(f)
            }
            if WebUse()
                WebShow()
        case "conv_rm":
            for i, x in ConvFiles
                if x = arg {
                    ConvFiles.RemoveAt(i)
                    break
                }
        case "conv_clear": ConvFiles.Length := 0
        case "x_show":
            if FileExist(arg)
                Run('explorer.exe /select,"' arg '"')
        case "x_copypath":
            A_Clipboard := arg
            Toast("COPIED", SubStr(arg, 1, 60), Clr.cyan)
        case "x_medal":
            base := EnvGet("LOCALAPPDATA") "\Medal"
            if FileExist(base "\Update.exe")
                ShellRun(base "\Update.exe", '--processStart "Medal.exe"')
            else if FileExist(base "\Medal.exe")
                ShellRun(base "\Medal.exe")
            else
                Toast("MEDAL", "Medal app not found", Clr.off)
        case "brave_open":
            exe := BraveExe(), urls := ""
            if exe = ""
                return Toast("BRAVE", "Brave isn't installed", Clr.off)
            for u in StrSplit(arg, "`n")
                if RegExMatch(u := Trim(u, " `r`t"), "i)^https?://[^\s`"]+$")
                    urls .= ' "' u '"'
            if urls != ""
                ShellRun(exe, "--new-window" urls)
        case "desk_folder":
            arg := Trim(RegExReplace(arg, '[\\/:*?"<>|]'))
            if arg != ""
                DeskFolder := arg, IniWrite(arg, INI, "Desktop", "Folder")
    }
}

; ==== WINDOWS SCREENSHOTS -> GALLERY ============================================
; Win+Shift+S, the Snipping Tool and the PrtSc key put a picture on the clipboard.
; Save those into the Gallery folder too (not images copied from a browser etc.).

WinShotClip(type) {
    if type != 2 || !DllCall("IsClipboardFormatAvailable", "UInt", 2)
        return
    clipOwner := DllCall("GetClipboardOwner", "Ptr"), exe := ""
    if clipOwner = A_ScriptHwnd                       ; NEXUS' own shots are already saved
        return
    if clipOwner
        try exe := WinGetProcessName("ahk_id " clipOwner)
    fromTool := RegExMatch(exe, "i)^(SnippingTool|ScreenClippingHost|ScreenSketch)\.exe$")
    prtsc := A_PriorKey = "PrintScreen" && A_TimeIdleKeyboard < 3000
    if !fromTool && !prtsc
        return
    if !DllCall("OpenClipboard", "Ptr", A_ScriptHwnd)
        return
    hbm := DllCall("GetClipboardData", "UInt", 2, "Ptr")
    copy := hbm ? DllCall("CopyImage", "Ptr", hbm, "UInt", 0, "Int", 0, "Int", 0, "UInt", 0x2000, "Ptr") : 0   ; LR_CREATEDIBSECTION
    DllCall("CloseClipboard")
    if !copy
        return
    path := SaveShot(copy, "Win")
    DllCall("gdi32\DeleteObject", "Ptr", copy)
    if path != "" {
        SplitPath(path, &fname)
        Toast("SAVED TO GALLERY", fname, Clr.cyan)
        if WebPage = "gallery"
            WebPush()
    }
}

; ==== DISCORD: send a file to the chat that's open ===============================
; Copies the file like Explorer does, switches to Discord, pastes, (Enter), switches back.
; Discord sees it exactly like you pasting it yourself.

global ConvFiles := []
global VoiceSecs := 0, VoiceNow := 0, VoiceSince := 0, VoiceDay := ""

DiscordWin() {
    prev := A_DetectHiddenWindows
    DetectHiddenWindows(true)
    found := 0
    for exe in ["Discord.exe", "DiscordPTB.exe", "DiscordCanary.exe"]
        for hw in WinGetList("ahk_exe " exe " ahk_class Chrome_WidgetWin_1")
            if InStr(WinGetTitle(hw), "Discord") {
                found := hw
                break 2
            }
    DetectHiddenWindows(prev)
    return found
}

FileToClipboard(path) {
    hMem := DllCall("GlobalAlloc", "UInt", 0x42, "UPtr", 20 + (StrLen(path) + 2) * 2, "Ptr")
    p := DllCall("GlobalLock", "Ptr", hMem, "Ptr")
    NumPut("UInt", 20, p, 0), NumPut("UInt", 1, p, 16)          ; DROPFILES: offset 20, wide names
    StrPut(path, p + 20, "UTF-16")
    DllCall("GlobalUnlock", "Ptr", hMem)
    if !DllCall("OpenClipboard", "Ptr", A_ScriptHwnd) {
        DllCall("GlobalFree", "Ptr", hMem)
        return false
    }
    DllCall("EmptyClipboard")
    DllCall("SetClipboardData", "UInt", 15, "Ptr", hMem)       ; CF_HDROP
    DllCall("CloseClipboard")
    return true
}

DiscordSend(path, enter := true) {
    if !FileExist(path)
        return Toast("DISCORD", "File not found", Clr.off)
    hw := DiscordWin()
    if !hw
        return Toast("DISCORD", "Open the Discord app first", Clr.off)
    big := FileGetSize(path) > 10 * 1024 * 1024
    if !FileToClipboard(path)
        return Toast("DISCORD", "Couldn't copy the file", Clr.off)
    back := WinExist("A")
    prev := A_DetectHiddenWindows
    DetectHiddenWindows(true)
    try WinShow(hw)
    if WinGetMinMax(hw) = -1
        WinRestore(hw)
    DetectHiddenWindows(prev)
    WinActivate(hw)
    if !WinWaitActive(hw, , 2)
        return Toast("DISCORD", "Couldn't switch to Discord", Clr.off)
    Sleep(250)
    Send("^v")
    if enter {
        Sleep(900)
        Send("{Enter}")
    }
    SplitPath(path, &fname)
    Toast(enter ? "SENT TO DISCORD" : "PASTED IN DISCORD", fname (big ? "  ·  over 10 MB, may need Nitro" : ""), big ? Clr.warn : Clr.ok)
    if enter && back && back != hw {
        Sleep(600)
        try WinActivate(back)
    }
}

; ---- Discord voice time: Discord has your mic open = you're in a call
VoiceActive() {
    static enumr := 0, iidMgr := 0
    try {
        if !enumr {
            enumr := ComObject("{BCDE0395-E52F-467C-8E3D-C4579291692E}", "{A95664D2-9614-4F35-A746-DE8DB63617E6}")
            iidMgr := Buffer(16)
            DllCall("ole32\CLSIDFromString", "WStr", "{77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F}", "Ptr", iidMgr)
        }
        ComCall(3, enumr, "Int", 1, "UInt", 1, "Ptr*", &coll := 0)          ; capture devices, active
        ComCall(3, coll, "UInt*", &n := 0)
        hit := false
        loop n {
            ComCall(4, coll, "UInt", A_Index - 1, "Ptr*", &dev := 0)
            ComCall(3, dev, "Ptr", iidMgr, "UInt", 23, "Ptr", 0, "Ptr*", &mgr := 0)
            ComCall(5, mgr, "Ptr*", &sen := 0)
            ComCall(3, sen, "Int*", &nSess := 0)
            loop nSess {
                ComCall(4, sen, "Int", A_Index - 1, "Ptr*", &ctl := 0)
                ComCall(3, ctl, "Int*", &st := 0)
                if st = 1 && !hit {
                    c2 := ComObjQuery(ctl, "{bfb7ff88-7239-4fc9-8fa2-07c950be9c6d}")
                    ComCall(14, c2, "UInt*", &vpid := 0)
                    nm := ""
                    try nm := ProcessGetName(vpid)
                    if RegExMatch(nm, "i)^Discord(PTB|Canary)?\.exe$")
                        hit := true
                }
                ObjRelease(ctl)
            }
            ObjRelease(sen), ObjRelease(mgr), ObjRelease(dev)
        }
        ObjRelease(coll)
        return hit
    }
    return false
}

VoiceTick() {
    global VoiceSecs, VoiceNow, VoiceSince, VoiceDay
    day := FormatTime(, "yyyyMMdd")
    if day != VoiceDay {
        VoiceDay := day
        VoiceSecs := Integer(IniRead(INI, "Voice", day, "0"))
    }
    on := VoiceActive()
    if on {
        if !VoiceNow
            VoiceSince := A_TickCount
        VoiceSecs += 5
        if Mod(VoiceSecs, 60) < 5
            IniWrite(VoiceSecs, INI, "Voice", day)
    } else if VoiceNow
        IniWrite(VoiceSecs, INI, "Voice", day)
    VoiceNow := on
}

VoiceWeek() {
    out := []
    loop 7 {
        d := DateAdd(A_Now, -(7 - A_Index), "Days")
        k := FormatTime(d, "yyyyMMdd")
        out.Push(Map("day", FormatTime(d, "ddd"), "secs", k = VoiceDay ? VoiceSecs : Integer(IniRead(INI, "Voice", k, "0"))))
    }
    return out
}

; ---- Steam game names for the overlay (the hub server writes data\steam_dirs.txt)
SteamGameName(pid) {
    static dirs := Map(), loaded := 0, byPid := Map()
    if !pid
        return ""
    if byPid.Has(pid)
        return byPid[pid]
    if A_TickCount - loaded > 60000 {
        loaded := A_TickCount, dirs := Map()
        dirs.CaseSense := "Off"
        try loop parse FileRead(A_ScriptDir "\nexus_web\data\steam_dirs.txt", "UTF-8"), "`n", "`r"
            if (t := InStr(A_LoopField, "`t"))
                dirs[SubStr(A_LoopField, 1, t - 1)] := SubStr(A_LoopField, t + 1)
    }
    name := ""
    try {
        p := ProcessGetPath(pid)
        if RegExMatch(p, "i)\\steamapps\\common\\([^\\]+)\\", &m) && dirs.Has(m[1])
            name := dirs[m[1]]
    }
    if byPid.Count > 200
        byPid := Map()
    byPid[pid] := name
    return name
}

; ---- small helpers for the hub pages
OpenSafe(url) {
    if RegExMatch(url, "i)^(https?://[^\s`"]+|steam://(rungameid|uninstall|nav|open|store|url|install)/[\w/.-]*)$")
        try ShellRun(url)
}

BraveExe() {
    for root in ["HKLM", "HKCU"]
        try {
            p := RegRead(root "\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\brave.exe")
            if FileExist(p)
                return p
        }
    for p in [A_ProgramFiles "\BraveSoftware\Brave-Browser\Application\brave.exe", EnvGet("LOCALAPPDATA") "\BraveSoftware\Brave-Browser\Application\brave.exe"]
        if FileExist(p)
            return p
    return ""
}

; ==== SESSION TIMER (yours to reset) + uptime ===================================

global SesSince := ""

FmtHMS(s) => Format("{}:{:02}:{:02}", s // 3600, Mod(s // 60, 60), Mod(s, 60))
FmtUp(s) => s >= 86400 ? (s // 86400) "d " Format("{:02}:{:02}", Mod(s // 3600, 24), Mod(s // 60, 60)) : FmtHMS(s)
SesSecs() => SesSince = "" ? 0 : Max(0, DateDiff(A_Now, SesSince, "Seconds"))

SesReset(*) {
    global SesSince
    SesSince := A_Now
    IniWrite(SesSince, INI, "Session", "Since")
    Toast("SESSION RESET", "Counting from 0:00:00", Clr.cyan)
    try OverlayDraw()
    WebPush()
}

; ==== TRANSLATE TEXT ON SCREEN ====================================================

global TrTo := "en", TrBox := ""

TrLangs() {
    static L := Map("en", "English", "sv", "Swedish", "es", "Spanish", "de", "German", "fr", "French", "it", "Italian", "pt", "Portuguese"
        , "nl", "Dutch", "pl", "Polish", "ru", "Russian", "uk", "Ukrainian", "tr", "Turkish", "ar", "Arabic", "fa", "Persian", "hi", "Hindi"
        , "ja", "Japanese", "ko", "Korean", "zh-CN", "Chinese (Simplified)", "zh-TW", "Chinese (Traditional)", "vi", "Vietnamese", "th", "Thai"
        , "id", "Indonesian", "fi", "Finnish", "no", "Norwegian", "da", "Danish", "el", "Greek", "he", "Hebrew", "iw", "Hebrew", "cs", "Czech"
        , "hu", "Hungarian", "ro", "Romanian", "bg", "Bulgarian", "sr", "Serbian", "hr", "Croatian", "sk", "Slovak", "lt", "Lithuanian"
        , "lv", "Latvian", "et", "Estonian", "tl", "Filipino", "ms", "Malay", "bn", "Bengali", "ur", "Urdu", "so", "Somali", "sw", "Swahili")
    return L
}
TrName(code) => TrLangs().Has(code) ? TrLangs()[code] : (TrLangs().Has(StrLower(code)) ? TrLangs()[StrLower(code)] : StrUpper(code))

UriEncode(s) {
    buf := Buffer(StrPut(s, "UTF-8"))
    StrPut(s, buf, "UTF-8")
    out := ""
    loop buf.Size - 1 {
        b := NumGet(buf, A_Index - 1, "UChar")
        out .= (b >= 0x30 && b <= 0x39) || (b >= 0x41 && b <= 0x5A) || (b >= 0x61 && b <= 0x7A) || b = 0x2D || b = 0x2E || b = 0x5F || b = 0x7E ? Chr(b) : Format("%{:02X}", b)
    }
    return out
}

; text from a screen area (same reader as Copy text, without the toasts)
OcrRead(r) {
    if !FileExist(OCRPS1)
        return ""
    w := r[3], h := r[4]
    scale := h < 40 ? 6 : h < 90 ? 5 : h < 200 ? 4 : h < 500 ? 3 : h < 1000 ? 2 : 1
    scale := Max(1, Min(scale, Floor(9000 / (Max(w, h) + 40))))
    hbm := GrabBitmap(r[1], r[2], w, h)
    img1 := A_Temp "\nexus_ocr1.png", img2 := A_Temp "\nexus_ocr2.png", out := A_Temp "\nexus_ocr.txt"
    try FileDelete(out)
    OcrPrep(hbm, w, h, scale, false, img1)
    OcrPrep(hbm, w, h, scale, true, img2)
    DllCall("gdi32\DeleteObject", "Ptr", hbm)
    try RunWait('powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' OCRPS1 '" "' img1 '|' img2 '" "' out '"', , "Hide")
    text := ""
    try text := Trim(FileRead(out, "UTF-8"), " `t`r`n")
    return text
}

Translate(text, to) {
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.Open("POST", "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" to "&dt=t", false)
        r.SetRequestHeader("Content-Type", "application/x-www-form-urlencoded;charset=UTF-8")
        r.SetTimeouts(5000, 5000, 10000, 10000)
        r.Send("q=" UriEncode(text))
        if r.Status != 200
            return {error: "translate service said " r.Status}
        j := JsonParse(r.ResponseText)
        out := ""
        for seg in j[1]
            if IsObject(seg) && seg.Length >= 1 && !IsObject(seg[1])
                out .= seg[1]
        return {text: out, from: j.Length >= 3 && !IsObject(j[3]) ? j[3] : ""}
    } catch as e {
        return {error: "no connection (" e.Message ")"}
    }
}

TranslateRegion(*) {
    if !(r := SelectRegion("DRAG OVER TEXT TO TRANSLATE IT"))
        return
    Toast("TRANSLATING...", "Reading the text", Clr.pink)
    text := OcrRead(r)
    if text = ""
        return Toast("NO TEXT FOUND", "Try a bigger area or clearer text", Clr.warn)
    res := Translate(text, TrTo)
    if res.HasOwnProp("error")
        return Toast("TRANSLATE FAILED", res.error, Clr.off)
    A_Clipboard := res.text
    TrShow(res.text, StrUpper(TrName(res.from)) "  →  " StrUpper(TrName(TrTo)), "right-click to close  ·  copied")
}

; small card that follows the mouse until you right-click (or press Esc)
TrShow(text, title, foot) {
    global TrBox
    TrHide()
    S := GxScale, maxW := Round(420 * S), pad := Round(14 * S)
    c0 := GxBegin(10, 10)
    tw := Min(maxW - pad * 2, Max(GxTextW(c0.G, title, 11 * S, "Consolas", 1), GxTextW(c0.G, text, 15 * S, "Segoe UI")) + 4)
    th := TrMeasure(c0.G, text, tw, 15 * S)
    GxEnd(c0)
    BW := Round(tw + pad * 2), BH := Round(pad + 18 * S + 6 * S + th + 8 * S + 16 * S + pad)
    c := GxBegin(BW + 20, BH + 20), G := c.G
    GxGlow(G, 10, 10, BW, BH, 12 * S, Clr.cyan, 0.6)
    GxRRectGrad(G, 10, 10, BW, BH, 12 * S, GxC(Clr.panel, 248), GxC(Clr.bg, 248), true)
    GxRRect(G, 10.5, 10.5, BW - 1, BH - 1, 12 * S, 0, GxC(Clr.cyan, 110), 1)
    GxText(G, title, 10 + pad, 10 + pad, tw, 18 * S, 11 * S, GxC(Clr.cyan), "Consolas", 1)
    TrDrawWrap(G, text, 10 + pad, 10 + pad + 24 * S, tw, th + 4, 15 * S, GxC(Clr.text))
    GxText(G, foot, 10 + pad, 10 + BH - pad - 16 * S, tw, 16 * S, 10 * S, GxC(Clr.dim), "Consolas", 0)
    win := GxWindow(true)
    CoordMode("Mouse", "Screen")
    MouseGetPos(&mx, &my)
    GxShow(c, win.Hwnd, 255, mx + 16, my + 20)
    GxEnd(c)
    TrBox := {win: win, w: BW + 20, h: BH + 20, born: A_TickCount}
    SetTimer(TrFollow, 15)
}

TrMeasure(G, txt, w, size) {
    rc := Buffer(16, 0), out := Buffer(16, 0), fmt := 0
    NumPut("Float", w, rc, 8), NumPut("Float", 5000, rc, 12)
    DllCall("gdiplus\GdipCreateStringFormat", "Int", 0, "Int", 0, "Ptr*", &fmt)
    DllCall("gdiplus\GdipMeasureString", "Ptr", G, "WStr", txt, "Int", -1, "Ptr", GxFont("Segoe UI", size, 0), "Ptr", rc, "Ptr", fmt, "Ptr", out, "Ptr", 0, "Ptr", 0)
    DllCall("gdiplus\GdipDeleteStringFormat", "Ptr", fmt)
    return Min(NumGet(out, 12, "Float"), 600)
}

TrDrawWrap(G, txt, x, y, w, h, size, argb) {
    fmt := 0, br := 0
    DllCall("gdiplus\GdipCreateStringFormat", "Int", 0, "Int", 0, "Ptr*", &fmt)
    DllCall("gdiplus\GdipSetStringFormatTrimming", "Ptr", fmt, "Int", 3)
    DllCall("gdiplus\GdipCreateSolidFill", "UInt", argb, "Ptr*", &br)
    rc := Buffer(16)
    NumPut("Float", x, rc, 0), NumPut("Float", y, rc, 4), NumPut("Float", w, rc, 8), NumPut("Float", h, rc, 12)
    DllCall("gdiplus\GdipDrawString", "Ptr", G, "WStr", txt, "Int", -1, "Ptr", GxFont("Segoe UI", size, 0), "Ptr", rc, "Ptr", fmt, "Ptr", br)
    DllCall("gdiplus\GdipDeleteBrush", "Ptr", br)
    DllCall("gdiplus\GdipDeleteStringFormat", "Ptr", fmt)
}

TrFollow() {
    if !TrBox
        return SetTimer(TrFollow, 0)
    if GetKeyState("RButton", "P") || GetKeyState("Escape", "P")
        return TrHide()
    CoordMode("Mouse", "Screen")
    MouseGetPos(&mx, &my)
    MonitorGetWorkArea(WebMonAt(mx, my), &l, &t, &r, &b)
    x := mx + 16, y := my + 20
    if x + TrBox.w > r
        x := mx - TrBox.w - 6
    if y + TrBox.h > b
        y := my - TrBox.h - 6
    try WinMove(x, y, , , "ahk_id " TrBox.win.Hwnd)
}

TrHide() {
    global TrBox
    SetTimer(TrFollow, 0)
    if TrBox
        try TrBox.win.Destroy()
    TrBox := ""
}

; ==== QR CODE READER (select it on screen) ========================================

QrRead(*) {
    if !(r := SelectRegion("DRAG OVER THE QR CODE"))
        return
    hbm := GrabBitmap(r[1], r[2], r[3], r[4])
    p1 := A_Temp "\nexus_qr1.png", p2 := A_Temp "\nexus_qr2.png"
    QrPrep(hbm, r[3], r[4], false, p1)
    QrPrep(hbm, r[3], r[4], true, p2)                 ; light-on-dark codes
    DllCall("gdi32\DeleteObject", "Ptr", hbm)
    Toast("READING QR CODE...", "One moment", Clr.pink)
    try {
        q := ComObject("WinHttp.WinHttpRequest.5.1")
        q.Open("POST", "http://127.0.0.1:" WebPort "/api/qr/read", false)
        q.SetRequestHeader("X-Nexus-Token", WebToken)
        q.SetRequestHeader("Content-Type", "application/json")
        q.SetTimeouts(3000, 3000, 60000, 60000)
        q.Send(Jx(Map("path", p1 "|" p2)))
        j := JsonParse(q.ResponseText)
    } catch as e {
        return Toast("QR FAILED", e.Message, Clr.off)
    }
    if j.Has("error")
        return Toast("NO QR CODE FOUND", j["error"], Clr.warn)
    A_Clipboard := j["text"]
    TrShow(j["text"], "QR CODE", "right-click to close  ·  copied" (RegExMatch(j["text"], "i)^https?://") ? "  ·  it's a link" : ""))
}

; ==== KEEP OVERLAYS ON TOP ========================================================
KeepOnTop(hwnd) {
    ; HWND_TOPMOST, no move / size / activate. Re-asserted every second because other
    ; topmost windows (game launchers, Discord/Steam overlays, the hub) can land above it
    DllCall("SetWindowPos", "Ptr", hwnd, "Ptr", -1, "Int", 0, "Int", 0, "Int", 0, "Int", 0, "UInt", 0x0013)
}

; ==== SOUNDBOARD (sounds play in the hub, to Voicemod / a virtual cable + your headphones) ====
global SbKeys := Map(), SbPtt := ""

SbFile() => A_ScriptDir "\nexus_web\data\soundboard.json"

SbLoad() {
    global SbKeys, SbPtt
    for k, id in SbKeys
        try Hotkey(k, "Off")
    SbKeys := Map()
    try cfg := JsonParse(FileRead(SbFile(), "UTF-8"))
    catch
        return
    used := Map()
    used.CaseSense := "Off"
    for a in Actions
        if a.reg != ""
            used[a.reg] := 1
    set := cfg.Has("settings") && IsObject(cfg["settings"]) ? cfg["settings"] : Map()
    SbPtt := set.Has("ptt") ? set["ptt"] : ""
    binds := []
    if cfg.Has("sounds") && IsObject(cfg["sounds"])
        for name, sd in cfg["sounds"]
            if IsObject(sd) && sd.Has("key") && sd["key"] != ""
                binds.Push([sd["key"], name, "play"])
    if cfg.Has("ttsSaved") && IsObject(cfg["ttsSaved"])
        for ln in cfg["ttsSaved"]
            if IsObject(ln) && ln.Has("key") && ln["key"] != "" && ln.Has("text")
                binds.Push([ln["key"], ln["text"], "tts"])
    if set.Has("stopKey") && set["stopKey"] != ""
        binds.Push([set["stopKey"], "", "stop"])
    for b in binds {
        k := RegExMatch(b[1], "i)Wheel|Button") ? b[1] : "$" b[1]
        if used.Has(k)
            continue
        try {
            Hotkey(k, SbHot.Bind(b[2], b[3]), "On")
            SbKeys[k] := b[2]
        }
    }
}

SbHot(name, op, *) {
    if !WebWin() {                       ; the hub plays the sounds: open it quietly first
        WebShow()
        SetTimer(WebHide, -2500)
    }
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(300, 300, 800, 800)
        r.Open("POST", "http://127.0.0.1:" WebPort "/api/sb/event", false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.SetRequestHeader("Content-Type", "application/json")
        r.Send(Jx(Map("id", name, "op", op)))
    }
}

TtsPrompt(*) {
    ib := InputBox("Type what to say. It's spoken through your mic (soundboard settings).", "NEXUS  ·  Text to speech", "w440 h120")
    if ib.Result = "OK" && Trim(ib.Value) != ""
        SbHot(Trim(ib.Value), "tts")
}

SbPttSet(down) {
    if SbPtt = ""
        return
    try Send("{Blind}{" SbPtt (down ? " down}" : " up}"))
}

; ==== QR: prepare the picture (bigger + white border, which QR readers need) ======
QrPrep(hbm, w, h, invert, path) {
    GdipStart()
    src := 0, dst := 0, g := 0, ia := 0
    DllCall("gdiplus\GdipCreateBitmapFromHBITMAP", "Ptr", hbm, "Ptr", 0, "Ptr*", &src)
    scale := Max(1, Ceil(600 / Max(1, Min(w, h))))
    scale := Max(1, Min(scale, Floor(3000 / Max(w, h))))
    pad := Round(Max(w, h) * scale * 0.12) + 20
    W2 := w * scale + pad * 2, H2 := h * scale + pad * 2
    DllCall("gdiplus\GdipCreateBitmapFromScan0", "Int", W2, "Int", H2, "Int", 0, "Int", 0x26200A, "Ptr", 0, "Ptr*", &dst)
    DllCall("gdiplus\GdipGetImageGraphicsContext", "Ptr", dst, "Ptr*", &g)
    DllCall("gdiplus\GdipGraphicsClear", "Ptr", g, "UInt", 0xFFFFFFFF)
    DllCall("gdiplus\GdipSetInterpolationMode", "Ptr", g, "Int", 5)        ; nearest neighbour: keeps the squares sharp
    DllCall("gdiplus\GdipSetPixelOffsetMode", "Ptr", g, "Int", 4)
    if invert {
        cm := Buffer(100, 0)
        loop 3
            NumPut("Float", -1, cm, ((A_Index - 1) * 5 + A_Index - 1) * 4), NumPut("Float", 1, cm, (4 * 5 + A_Index - 1) * 4)
        NumPut("Float", 1, cm, (3 * 5 + 3) * 4), NumPut("Float", 1, cm, (4 * 5 + 4) * 4)
        DllCall("gdiplus\GdipCreateImageAttributes", "Ptr*", &ia)
        DllCall("gdiplus\GdipSetImageAttributesColorMatrix", "Ptr", ia, "Int", 0, "Int", 1, "Ptr", cm, "Ptr", 0, "Int", 0)
    }
    DllCall("gdiplus\GdipDrawImageRectRectI", "Ptr", g, "Ptr", src, "Int", pad, "Int", pad, "Int", w * scale, "Int", h * scale
        , "Int", 0, "Int", 0, "Int", w, "Int", h, "Int", 2, "Ptr", ia, "Ptr", 0, "Ptr", 0)
    clsid := Buffer(16)
    DllCall("ole32\CLSIDFromString", "WStr", "{557CF406-1A04-11D3-9A73-0000F81EF32E}", "Ptr", clsid)
    DllCall("gdiplus\GdipSaveImageToFile", "Ptr", dst, "WStr", path, "Ptr", clsid, "Ptr", 0)
    if ia
        DllCall("gdiplus\GdipDisposeImageAttributes", "Ptr", ia)
    DllCall("gdiplus\GdipDeleteGraphics", "Ptr", g)
    DllCall("gdiplus\GdipDisposeImage", "Ptr", dst)
    DllCall("gdiplus\GdipDisposeImage", "Ptr", src)
}


; ==== Key remap (overlay page button, no hotkey) ==================================
; Lists are comma separated: "a,s,np5,np6". Typing "as56" (no commas or spaces) also works as single keys.
; np0-np9 and np. are the keypad keys; they are caught with NumLock on AND off.
global KmOn := false, KmFrom := IniRead(INI, "Remap", "From", "a,s,np5,np6"), KmTo := IniRead(INI, "Remap", "To", "x,c,v,b")

KmActive(*) => KmOn && !WinActive(WEBTITLE)                  ; never remap while typing in the hub itself

KmList(v) {                                                   ; text -> array of clean key tokens
    v := StrLower(Trim(v))
    out := []
    if !RegExMatch(v, "[\s,;]") {
        if RegExMatch(v, "^np[0-9.]$") 
            return [v]
        v := RegExReplace(v, "[^a-z0-9]")
        loop parse v
            out.Push(A_LoopField)
        return out
    }
    for t in StrSplit(RegExReplace(v, "[\s;]+", ","), ",") {
        t := Trim(t)
        if RegExMatch(t, "^([a-z0-9]|np[0-9.])$")
            out.Push(t)
        else if t != ""
            return []
    }
    return out
}

KmNames(t) {                                                  ; token -> AHK key names (keypad: NumLock on and off)
    static np := Map("0", ["Numpad0", "NumpadIns"], "1", ["Numpad1", "NumpadEnd"], "2", ["Numpad2", "NumpadDown"], "3", ["Numpad3", "NumpadPgDn"]
        , "4", ["Numpad4", "NumpadLeft"], "5", ["Numpad5", "NumpadClear"], "6", ["Numpad6", "NumpadRight"], "7", ["Numpad7", "NumpadHome"]
        , "8", ["Numpad8", "NumpadUp"], "9", ["Numpad9", "NumpadPgUp"], ".", ["NumpadDot", "NumpadDel"])
    return SubStr(t, 1, 2) = "np" ? np[SubStr(t, 3)] : [t]
}

KmReg(a, b, on := "On") {                                     ; own function so each pair keeps its own letters
    try Hotkey("*$" a, (*) => Send("{Blind}{" b " down}"), on)
    try Hotkey("*$" a " up", (*) => Send("{Blind}{" b " up}"), on)
}

KmApply() {
    global KmOn, KmFrom, KmTo
    HotIf(KmActive)
    fl := KmList(KmFrom), tl := KmList(KmTo)
    for i, t in fl
        for n in KmNames(t)
            KmReg(n, "x", "Off")
    if KmOn {
        for i, t in fl
            if tl.Has(i)
                for n in KmNames(t)
                    KmReg(n, tl[i])
    }
    HotIf()
}

KmCheck(f, t) {                                               ; returns "" when fine, else the problem
    if f.Length = 0 || f.Length != t.Length
        return "Both boxes need the same number of keys"
    seen := Map()
    for x in f {
        if seen.Has(x)
            return "Key " x " is listed twice"
        seen[x] := 1
    }
    for x in t
        if SubStr(x, 1, 2) = "np"
            return "Keypad keys work on the Press side only"
    return ""
}

KmToggle() {
    global KmOn
    if !KmOn && (bad := KmCheck(KmList(KmFrom), KmList(KmTo)))
        return Toast("KEY REMAP", bad, Clr.off)
    KmOn := !KmOn
    KmApply()
    Toast("KEY REMAP", KmOn ? "on" : "off", KmOn ? Clr.ok : Clr.off)
}

KmSet(arg) {
    global KmOn, KmFrom, KmTo
    parts := StrSplit(arg, "|", , 2)
    if parts.Length < 2
        return
    f := KmList(parts[1]), t := KmList(parts[2])
    if bad := KmCheck(f, t)
        return Toast("KEY REMAP", bad, Clr.off)
    was := KmOn
    if was
        KmOn := false, KmApply()                              ; drop the old keys first
    KmFrom := KmJoin(f), KmTo := KmJoin(t)
    IniWrite(KmFrom, INI, "Remap", "From"), IniWrite(KmTo, INI, "Remap", "To")
    if was
        KmOn := true, KmApply()
    Toast("KEY REMAP", "Saved", Clr.ok)
}

KmJoin(a) {
    r := ""
    for x in a
        r .= (r = "" ? "" : ",") x
    return r
}

; ==== hub state + start =========================================================

WebState3(st) {
    st["sys"]["up"] := A_TickCount // 1000, st["sys"]["ses"] := SesSecs()
    st["spotify"] := SpotState()
    st["stats"] := Map("listen", LsOn ? 1 : 0, "input", InOn ? 1 : 0, "todayListen", Round(LsTodaySecs()), "spLock", SpotLockPause ? 1 : 0)
    langs := []
    if WebPage = "capture" || WebPage = "qr"
        for k, v in TrLangs()
            if k != "iw"
                langs.Push(Map("code", k, "name", v))
    st["tr"] := Map("to", TrTo, "langs", langs)
    st["km"] := Map("on", KmOn ? 1 : 0, "from", KmFrom, "to", KmTo)
    st["sys"]["cpuT"] := CpuTemp, st["sys"]["gpuT"] := GpuTemp, st["sys"]["tSrc"] := CpuTempSrc
    st["voice"] := Map("today", VoiceSecs, "now", VoiceNow ? 1 : 0, "call", VoiceNow ? (A_TickCount - VoiceSince) // 1000 : 0, "week", WebPage = "discord" ? VoiceWeek() : [], "discord", DiscordWin() ? 1 : 0)
    if WebPage = "convert" {
        cf := []
        for f in ConvFiles
            if FileExist(f) {
                SplitPath(f, &fn, , &fx)
                cf.Push(Map("path", f, "name", fn, "ext", StrLower(fx), "size", FormatBytes(FileGetSize(f))))
            }
        st["conv"] := Map("files", cf)
    }
    if WebPage = "desk" {
        files := [], cats := Map(), bytes := 0
        for f in DeskPlan() {
            files.Push(Map("name", f.name, "cat", f.cat, "size", FormatBytes(f.size)))
            cats[f.cat] := (cats.Has(f.cat) ? cats[f.cat] : 0) + 1, bytes += f.size
        }
        st["desk"] := Map("folder", DeskFolder, "path", A_Desktop, "files", files, "cats", cats, "total", FormatBytes(bytes), "undo", DeskUndo.Length, "last", DeskLast)
    }
    return st
}

ExtrasStart() {
    ; the input display / booster / clipboard tools were removed: clear what they left behind
    for sec in ["Keys2", "Boost", "Clipboard"]
        try IniDelete(INI, sec)
    try FileDelete(EnvGet("LOCALAPPDATA") "\NEXUS\clipboard.json")
    global DeskFolder, SesSince, TrTo
    DeskFolder := IniRead(INI, "Desktop", "Folder", "Desktop Files")
    SesSince := IniRead(INI, "Session", "Since", "")
    if !RegExMatch(SesSince, "^\d{14}$")
        SesSince := A_Now, IniWrite(SesSince, INI, "Session", "Since")
    if IniRead(INI, "Session", "Fix150", "0") != "1" {          ; one time only: put the session timer back to 150 hours
        SesSince := DateAdd(A_Now, -150, "Hours")
        IniWrite(SesSince, INI, "Session", "Since"), IniWrite("1", INI, "Session", "Fix150")
    }
    TrTo := IniRead(INI, "Translate", "To", "en")
    try {                                              ; the hub's code checker runs AutoHotkey to check scripts
        f := FileOpen(A_ScriptDir "\nexus_web\data\ahk_path.txt", "w", "UTF-8")
        f.Write(A_AhkPath), f.Close()
    }
    OnClipboardChange(WinShotClip)
    SbLoad()
    VoiceTick()
    SetTimer(VoiceTick, 5000)
    TempTick()
    SetTimer(TempTick, 2000)
}

; ==== GAME SESSION RECAPS =======================================================
; Every game you play gets a recap saved in the hub (Gaming > Recaps): how long you
; played, average FPS, 1% lows, top FPS and the hottest your CPU / GPU got.
; A "game" = a known game exe, a Steam game, or any app running fullscreen.

global RecapList := Map()                 ; pid -> running session
global OvLastFps := -1, OvLastFpsT := 0, OvLastCpu := -1, OvLastGpu := -1
global RecapNotGame := Map("chrome.exe", 1, "brave.exe", 1, "msedge.exe", 1, "firefox.exe", 1, "opera.exe", 1
    , "discord.exe", 1, "spotify.exe", 1, "code.exe", 1, "steam.exe", 1, "steamwebhelper.exe", 1, "medal.exe", 1
    , "vlc.exe", 1, "claude.exe", 1, "blender.exe", 1, "unity.exe", 1, "robloxstudiobeta.exe", 1, "obs64.exe", 1
    , "voicemod.exe", 1, "wmplayer.exe", 1, "microsoft.media.player.exe", 1, "photos.exe", 1, "notepad.exe", 1
    , "windowsterminal.exe", 1, "cmd.exe", 1, "powershell.exe", 1, "taskmgr.exe", 1, "hwinfo64.exe", 1
    , "mpc-hc64.exe", 1, "potplayermini64.exe", 1, "snippingtool.exe", 1, "screenclippinghost.exe", 1)
global RecapKnown := Map("robloxplayerbeta.exe", 1, "beamng.drive.x64.exe", 1, "javaw.exe", 1, "brawlhalla.exe", 1
    , "projectzomboid64.exe", 1, "minecraft.windows.exe", 1)

RecapGameName(hwnd, pid, exe) {
    if exe = "" || SessSkip.Has(exe) || RecapNotGame.Has(exe)
        return ""
    if RecapKnown.Has(exe)
        return SessName(exe)
    if (n := SteamGameName(pid)) != ""
        return n
    if IsFullscreen(hwnd) {
        try {
            if WinGetClass(hwnd) ~= "i)^(Progman|WorkerW|Shell_TrayWnd)$"
                return ""
        }
        return SessName(exe)
    }
    return ""
}

RecapTick() {
    static selfPid := DllCall("GetCurrentProcessId")
    for pid in [RecapList*]
        if !ProcessExist(pid)
            RecapEnd(pid)
    try {
        hwnd := WinExist("A")
        if !hwnd
            return
        pid := WinGetPID(hwnd), exe := StrLower(WinGetProcessName(hwnd))
    } catch
        return
    if pid = selfPid
        return
    if !RecapList.Has(pid) {
        name := RecapGameName(hwnd, pid, exe)
        if name = ""
            return
        RecapList[pid] := {name: name, exe: exe, began: A_Now, beganTick: A_TickCount, focus: 0
            , fpsList: [], hotCpu: -1, hotGpu: -1, loadCpu: 0, loadGpu: 0, nLoad: 0}
    }
    rs := RecapList[pid]
    rs.focus += 2
    fps := -1
    if OvOn && OvGui && OvApp.pid = pid && A_TickCount - OvLastFpsT < 3500 {
        fps := OvLastFps                                   ; the overlay already measures it
        if OvLastCpu >= 0
            rs.loadCpu += OvLastCpu, rs.loadGpu += OvLastGpu, rs.nLoad += 1
    } else if A_IsAdmin && PmEnsure(pid)
        fps := PmFps()
    if fps > 0 && rs.fpsList.Length < 30000
        rs.fpsList.Push(fps)
    if CpuTemp > rs.hotCpu
        rs.hotCpu := CpuTemp
    if GpuTemp > rs.hotGpu
        rs.hotGpu := GpuTemp
}

RecapEnd(pid, cut := false) {
    if !RecapList.Has(pid)
        return
    rs := RecapList[pid]
    RecapList.Delete(pid)
    if PM.target = pid && !OvOn
        PmStop()
    secs := (A_TickCount - rs.beganTick) // 1000
    if secs < 120                                          ; ignore quick opens
        return
    rec := Map("id", A_Now "_" pid, "game", rs.name, "exe", rs.exe, "start", rs.began, "end", A_Now
        , "secs", secs, "focus", rs.focus, "cpuT", rs.hotCpu, "gpuT", rs.hotGpu, "cut", cut ? 1 : 0)
    n := rs.fpsList.Length
    if n {
        s := "", sum := 0, mx := 0
        for v in rs.fpsList
            s .= v "`n", sum += v, mx := Max(mx, v)
        s := Sort(RTrim(s, "`n"), "N")
        low := StrSplit(s, "`n")
        k := Max(1, n // 100), lsum := 0
        loop k
            lsum += low[A_Index]
        rec["fpsAvg"] := Round(sum / n), rec["fpsLow"] := Round(lsum / k), rec["fpsMax"] := mx
        spark := [], step := n / Min(n, 60)                ; up to 60 points for the graph
        loop Min(n, 60) {
            a := Floor((A_Index - 1) * step) + 1, b := Max(a, Floor(A_Index * step))
            t := 0
            loop b - a + 1
                t += rs.fpsList[a + A_Index - 1]
            spark.Push(Round(t / (b - a + 1)))
        }
        rec["spark"] := spark
    }
    if rs.nLoad
        rec["cpuL"] := Round(rs.loadCpu / rs.nLoad), rec["gpuL"] := Round(rs.loadGpu / rs.nLoad)
    RecapSave(rec)
}

RecapSave(rec) {
    body := Jx(rec)
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(500, 500, 1500, 1500)
        r.Open("POST", "http://127.0.0.1:" WebPort "/api/recaps/add", false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.SetRequestHeader("Content-Type", "application/json")
        r.Send(body)
        if r.Status = 200
            return
    }
    ; hub server not running: keep it, the server picks it up next time
    try FileAppend(body "`n", A_ScriptDir "\nexus_web\data\recaps_pending.jsonl", "UTF-8-RAW")
}

RecapFlush() {
    for pid in [RecapList*]
        RecapEnd(pid, true)
}

RecapStart() {
    SetTimer(RecapTick, 2000)
}

; ==== STARTUP GREETING ==========================================================
; A few seconds after NEXUS starts: "Good evening, <name>" with the weather, which games
; updated since last time and how many free games there are. Not more than every 3 hours.
GreetStart() {
    SetTimer(GreetRun, -5000)
}

GreetRun() {
    static tries := 0
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(1000, 1000, 15000, 15000)
        r.Open("GET", "http://127.0.0.1:" WebPort "/api/greet?boot=1&t=" WebToken, false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.Send()
        if r.Status != 200
            throw Error("status " r.Status)
        g := JsonParse(r.ResponseText)
    } catch as e {
        if ++tries < 4                                     ; server still starting
            SetTimer(GreetRun, -4000)
        else
            NxLog("greeting failed: " e.Message)
        return
    }
    if !g.Has("showN") || g["showN"] != 1
        return
    Toast(StrUpper(g["part"] (g["name"] != "" ? ", " g["name"] : "")), g["short"], Clr.cyan)
    if g.Has("speakN") && g["speakN"] = 1 {
        try {
            static greetVoice := ComObject("SAPI.SpVoice")
            greetVoice.Speak(g["text"], 1)                          ; 1 = don't wait for it to finish
        }
    }
}

; ==== SCROLLING SCREENSHOT ====================================================
; Drag over the part of the screen that scrolls (a web page, chat, document). NEXUS scrolls it for you,
; takes a picture after every step, lines the pictures up and joins them into one tall image
; (copied to the clipboard and saved in your screenshot folder). Esc stops early.

global ScrollBusy := false

ShotScroll(*) {
    global ScrollBusy, Capturing
    if ScrollBusy || Capturing
        return
    if !(r := SelectRegion("DRAG OVER THE PART THAT SCROLLS"))
        return
    ScrollBusy := true
    try ScrollRun(r[1], r[2], r[3], r[4])
    try Hotkey("*Escape", "Off")
    ScrollBusy := false
}

ScrollRun(x, y, w, h) {
    global LastShot
    if w < 40 || h < 80
        return Toast("SCROLL SHOT", "Drag over a bigger area", Clr.off)
    stride := w * 4, minOv := Max(24, h // 8), maxRows := 30000
    MouseGetPos(&ox, &oy)
    MouseMove(x + w // 2, y + h // 2, 0)
    Hotkey("*Escape", NoOp, "On S")
    Toast("SCROLL SHOT", "Scrolling it for you...  Esc stops", Clr.cyan)
    Sleep(900)
    ToastHide()                                          ; so the message isn't in the pictures
    Sleep(200)
    prev := ScrollGrab(x, y, w, h)
    parts := [prev]
    total := h, notches := 1, perNotch := 0, frames := 1, why := "reached the end"
    loop {
        if GetKeyState("Escape", "P") {
            why := "stopped"
            break
        }
        if frames >= 80 || total >= maxRows {
            why := "length limit reached"
            break
        }
        Send("{WheelDown " notches "}")
        Sleep(420)
        cur := ScrollGrab(x, y, w, h)
        d := ScrollOverlap(prev, cur, w, h, perNotch ? notches * perNotch : 1, minOv)
        if d = 0 {
            if frames = 1
                why := "nothing scrolled (click inside it once, then try again)"
            break
        }
        if d < 0 {
            why := "couldn't line the pictures up"
            break
        }
        if !perNotch {
            perNotch := d                                   ; how far one wheel click moves this window
            notches := Max(1, Floor(h * 0.7 / perNotch))
        }
        part := Buffer(d * stride)
        DllCall("RtlMoveMemory", "Ptr", part, "Ptr", cur.Ptr + (h - d) * stride, "UPtr", d * stride)
        parts.Push(part)
        total += d, prev := cur, frames++
    }
    try Hotkey("*Escape", "Off")
    MouseMove(ox, oy, 0)
    if frames < 2 {
        return Toast("SCROLL SHOT", "Nothing to join: " why, Clr.off)
    }
    GdipStart()
    full := Buffer(total * stride), off := 0
    for pt in parts
        DllCall("RtlMoveMemory", "Ptr", full.Ptr + off, "Ptr", pt, "UPtr", pt.Size), off += pt.Size
    parts := "", prev := ""
    pBmp := 0
    DllCall("gdiplus\GdipCreateBitmapFromScan0", "Int", w, "Int", total, "Int", stride, "Int", 0x22009, "Ptr", full, "Ptr*", &pBmp)
    if !pBmp
        return Toast("SCROLL SHOT", "Couldn't build the picture", Clr.off)
    path := ""
    if CapSave {
        try DirCreate(CapFolder)
        clsid := Buffer(16)
        DllCall("ole32\CLSIDFromString", "WStr", "{557CF406-1A04-11D3-9A73-0000F81EF32E}", "Ptr", clsid)
        p := CapFolder "\Scroll_" FormatTime(, "yyyy-MM-dd_HH-mm-ss") "_" A_MSec ".png"
        if DllCall("gdiplus\GdipSaveImageToFile", "Ptr", pBmp, "WStr", p, "Ptr", clsid, "Ptr", 0) = 0
            path := p, LastShot := p
    }
    clip := ""
    if total * stride < 400000000 {
        hbm := 0
        DllCall("gdiplus\GdipCreateHBITMAPFromBitmap", "Ptr", pBmp, "Ptr*", &hbm, "UInt", 0xFFFFFFFF)
        if hbm {
            BitmapToClipboard(hbm)
            clip := "copied  +  "
        }
    }
    DllCall("gdiplus\GdipDisposeImage", "Ptr", pBmp)
    full := ""
    SplitPath(path, &fname)
    Toast("SCROLL SHOT  " w " × " total, (path != "" ? clip "saved  " fname : (clip != "" ? "Copied to clipboard" : "Too large to copy")) "   ·   " why, Clr.cyan)
}

; one stable copy of the area (waits until it stops changing, e.g. smooth scrolling finishing)
ScrollGrab(x, y, w, h) {
    a := ScrollBuf(x, y, w, h)
    loop 8 {
        Sleep(90)
        b := ScrollBuf(x, y, w, h)
        if DllCall("ntdll\RtlCompareMemory", "Ptr", a, "Ptr", b, "UPtr", a.Size, "UPtr") = a.Size
            return b
        a := b
    }
    return a
}

; the area's pixels as top-down 32-bit rows
ScrollBuf(x, y, w, h) {
    hbm := GrabBitmap(x, y, w, h)
    buf := Buffer(w * h * 4)
    bmi := Buffer(40, 0)
    NumPut("UInt", 40, bmi, 0), NumPut("Int", w, bmi, 4), NumPut("Int", -h, bmi, 8), NumPut("UShort", 1, bmi, 12), NumPut("UShort", 32, bmi, 14)
    hdc := DllCall("GetDC", "Ptr", 0, "Ptr")
    DllCall("gdi32\GetDIBits", "Ptr", hdc, "Ptr", hbm, "UInt", 0, "UInt", h, "Ptr", buf, "Ptr", bmi, "UInt", 0)
    DllCall("ReleaseDC", "Ptr", 0, "Ptr", hdc)
    DllCall("gdi32\DeleteObject", "Ptr", hbm)
    return buf
}

; How far the picture moved up between two frames: rows d..h of prev must equal rows 0..h-d of next.
; Returns 0 when nothing moved, -1 when no match was found.
ScrollOverlap(p, n, w, h, want, minOv) {
    stride := w * 4
    if DllCall("ntdll\RtlCompareMemory", "Ptr", p, "Ptr", n, "UPtr", p.Size, "UPtr") = p.Size
        return 0
    maxD := h - minOv
    want := Min(Max(want, 1), maxD)
    cand := []
    loop Max(want, maxD - want) + 1 {
        k := A_Index - 1
        if want + k <= maxD
            cand.Push(want + k)
        if k > 0 && want - k >= 1
            cand.Push(want - k)
    }
    for d in cand {                                     ; exact match first
        len := (h - d) * stride
        if DllCall("ntdll\RtlCompareMemory", "Ptr", p.Ptr + d * stride, "Ptr", n, "UPtr", len, "UPtr") = len
            return d
    }
    for d in cand {                                     ; then allow a few changed rows (video, animation, a blinking cursor)
        rows := h - d, maxBad := rows // 25, bad := 0
        loop rows {
            r := A_Index - 1
            if DllCall("ntdll\RtlCompareMemory", "Ptr", p.Ptr + (d + r) * stride, "Ptr", n.Ptr + r * stride, "UPtr", stride, "UPtr") < stride {
                bad++
                if bad > maxBad
                    break
            }
        }
        if bad <= maxBad
            return d
    }
    return -1
}


; ==== RECYCLE BIN (tray) =====================================================
; Tray menu shows how full the bin is; clicking it opens the bin.
; "Empty recycle bin…" uses Windows' own "are you sure?" box.

global BinMenu := "Recycle bin: checking…"

; [items, bytes] for the bins on all drives (cached a few seconds; the query can be slow)
BinInfo(fresh := false) {
    static last := 0, cache := [0, 0]
    if !fresh && A_TickCount - last < 4000
        return cache
    buf := Buffer(24, 0)                    ; SHQUERYRBINFO: cbSize, i64Size, i64NumItems
    NumPut("UInt", 24, buf, 0)
    if DllCall("shell32\SHQueryRecycleBinW", "Ptr", 0, "Ptr", buf, "Int") = 0
        cache := [NumGet(buf, 16, "Int64"), NumGet(buf, 8, "Int64")]
    ; intentional: a failed query keeps the last numbers (tray text only); it is asked again in 4 s
    last := A_TickCount
    return cache
}

BinSizeTxt(bytes) {
    if bytes >= 1073741824
        return Round(bytes / 1073741824, 1) " GB"
    if bytes >= 1048576
        return Round(bytes / 1048576) " MB"
    return Round(bytes / 1024) " KB"
}

BinOpen(*) {
    try Run("shell:RecycleBinFolder")
    catch as e
        Toast("COULDN'T OPEN THE BIN", e.Message, Clr.off)
}

BinEmpty(*) {
    b := BinInfo(true)
    if !b[1]
        return Toast("BIN ALREADY EMPTY", "Nothing to delete", Clr.dim)
    ; flags 0 = Windows asks "permanently delete?" first, with its normal progress and sound
    hr := DllCall("shell32\SHEmptyRecycleBinW", "Ptr", A_ScriptHwnd, "Ptr", 0, "UInt", 0, "Int")
    Sleep(300)
    left := BinInfo(true)
    if hr = 0 && !left[1]
        Toast("BIN EMPTIED", "Freed " BinSizeTxt(b[2]) " (" b[1] " items)", Clr.ok)
    else if hr = -2147023673 || left[1] = b[1]      ; 0x800704C7 = you pressed No
        Toast("NOT EMPTIED", "Nothing was deleted", Clr.dim)
    else
        Toast("BIN NOT FULLY EMPTIED", left[1] " items left (Windows code " Format("0x{:08X}", hr & 0xFFFFFFFF) ")", Clr.warn)
    BinTrayUpdate()
}

; renames the tray line and greys out "Empty" when there's nothing to empty
BinTrayUpdate() {
    global BinMenu
    b := BinInfo()
    name := b[1] ? "Recycle bin: " b[1] " items · " BinSizeTxt(b[2]) : "Recycle bin: empty"
    try {
        if name != BinMenu {
            A_TrayMenu.Rename(BinMenu, name)
            BinMenu := name
        }
        b[1] ? A_TrayMenu.Enable("Empty recycle bin…") : A_TrayMenu.Disable("Empty recycle bin…")
    } catch {
        ; intentional: runs every 2 s and only before the tray menu exists can this fail;
        ; the label just stays as it was until the next tick
    }
    return b
}

; ==== SPOTIFY ================================================================
; Play/pause, next and previous go straight to the Spotify app (WM_APPCOMMAND),
; so they work while a game has focus and never hit a YouTube video in Brave.
; Spotify's window title is "Artist - Song" while playing, "Spotify Premium" when paused.

; Spotify's main window, even when it's minimized or closed to the tray; 0 if not running
SpotWin() {
    prev := A_DetectHiddenWindows
    DetectHiddenWindows(true)
    found := 0, hidden := 0
    try {
        for h in WinGetList("ahk_exe Spotify.exe") {
            if WinGetTitle(h) = "" || !InStr(WinGetClass(h), "Chrome_WidgetWin")
                continue
            if DllCall("IsWindowVisible", "Ptr", h) {
                found := h
                break
            }
            if !hidden
                hidden := h
        }
    } catch TargetError {
        ; intentional: a Spotify window closed while we looked at it; use what was found so far
    }
    DetectHiddenWindows(prev)
    return found ? found : hidden
}

; Map for the hub: run, playing, artist, song (remembers the last song while paused)
SpotState() {
    static lastArtist := "", lastSong := ""
    h := SpotWin()
    if !h
        return Map("run", 0, "playing", 0, "artist", "", "song", "")
    t := "", prev := A_DetectHiddenWindows
    DetectHiddenWindows(true)                 ; Spotify closed to the tray = hidden window
    try t := WinGetTitle(h)
    catch TargetError
        t := ""                               ; intentional: window just closed = nothing playing
    DetectHiddenWindows(prev)
    playing :=!RegExMatch(t, "i)^Spotify( Premium| Free)?$") && InStr(t, " - ")
    if playing {
        p := InStr(t, " - ")
        lastArtist := SubStr(t, 1, p - 1), lastSong := SubStr(t, p + 3)
    }
    return Map("run", 1, "playing", playing ? 1 : 0, "artist", lastArtist, "song", lastSong)
}

SpotCmd(code) {
    if !(h := SpotWin()) {
        Toast("SPOTIFY ISN'T OPEN", "Start Spotify first", Clr.warn)
        return false
    }
    DllCall("PostMessage", "Ptr", h, "UInt", 0x319, "Ptr", h, "Ptr", code << 16)   ; WM_APPCOMMAND
    return true
}

; small toast with what's on, shortly after Spotify has switched
SpotNotify() {
    s := SpotState()
    if !s["run"]
        return
    if s["playing"]
        Toast("NOW PLAYING", s["song"] "  ·  " s["artist"], Clr.ok)
    else
        Toast("SPOTIFY PAUSED", s["song"] != "" ? s["song"] "  ·  " s["artist"] : "", Clr.dim)
}

SpotPlayPause() => SpotCmd(14) && SetTimer(SpotNotify, -600)
SpotNext()      => SpotCmd(11) && SetTimer(SpotNotify, -800)
SpotPrev()      => SpotCmd(12) && SetTimer(SpotNotify, -800)

; Like: the hub server presses Spotify's "Add to Liked Songs" button through accessibility,
; so nothing changes on screen. Unliking (or no hub server) falls back to Spotify's own
; Alt+Shift+B, which only works while Spotify is in front: a split-second flip and back.
; Runs on a timer so a click in the hub never waits on it.
SpotLike() {
    SetTimer(SpotLikeRun, -10)
}

SpotLikeRun() {
    if !SpotWin()
        return Toast("SPOTIFY ISN'T OPEN", "Start Spotify first", Clr.warn)
    s := SpotState()
    song := s["song"] != "" ? s["song"] "  ·  " s["artist"] : "Current song"
    done := ""
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(500, 500, 4000, 4000)
        r.Open("POST", "http://127.0.0.1:" WebPort "/api/spotify/like", false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.SetRequestHeader("Content-Type", "application/json")
        r.Send("{}")
        if r.Status = 200 && RegExMatch(r.ResponseText, '"done"\s*:\s*"(\w+)"', &m)
            done := m[1]
    } catch {
        ; intentional: hub server not running or slow; the Alt+Shift+B fallback below still likes
        ; the song and shows its own toast
        done := ""
    }
    if done = "liked"
        return Toast("♥  ADDED TO LIKED SONGS", song, Clr.ok)
    if done = "already"
        return SpotLikeFlip(song, "REMOVED FROM LIKED SONGS")
    SpotLikeFlip(song, "LIKE / UNLIKE")       ; server or button not available: toggle with Spotify's shortcut
}

SpotLikeFlip(song, title) {
    if !(h := SpotWin())
        return
    DetectHiddenWindows(true)
    back := WinExist("A")
    vis := DllCall("IsWindowVisible", "Ptr", h), mm := 0
    try mm := WinGetMinMax(h)
    catch TargetError
        return Toast("COULDN'T LIKE", "Spotify closed", Clr.warn)
    ok := false, err := ""
    try {
        if !vis
            WinShow(h)
        WinActivate(h)
        if WinWaitActive(h, , 1) {
            Send("!+b")
            Sleep(150)
            ok := true
        } else
            err := "Spotify didn't come to the front"
    } catch as e
        err := e.Message
    ; always put things back the way they were, even if the like failed
    try {
        if !vis
            WinHide(h)
        else if mm = -1
            WinMinimize(h)
        if back && back != h
            WinActivate(back)
    } catch as e
        err := err != "" ? err : "Couldn't switch back: " e.Message
    if ok
        Toast(title, song, Clr.pink)
    else
        Toast("COULDN'T LIKE", err, Clr.warn)
}

SpotOpen() {
    if h := SpotWin() {
        DetectHiddenWindows(true)
        try {
            WinShow(h)
            if WinGetMinMax(h) = -1
                WinRestore(h)
            WinActivate(h)
        } catch as e
            Toast("COULDN'T SHOW SPOTIFY", e.Message, Clr.warn)
    } else {
        try Run("spotify:")
        catch as e
            Toast("COULDN'T START SPOTIFY", "Is it installed? " e.Message, Clr.off)
    }
}

; ==== MOVE WINDOW (Ctrl + Alt + drag) =========================================
; Hold the keybind's modifiers, press the left mouse button anywhere on a window
; and drag: the whole window follows. Skips the desktop, the taskbar and maximized windows.

DragMoveWin() {
    MouseGetPos(&mx, &my, &hwnd)
    if !hwnd
        return
    hwnd := DllCall("GetAncestor", "Ptr", hwnd, "UInt", 2, "Ptr")      ; the top-level window
    try cls := WinGetClass(hwnd)
    catch TargetError
        return                                ; intentional: the window closed as you clicked
    if RegExMatch(cls, "^(Progman|WorkerW|Shell_TrayWnd|Shell_SecondaryTrayWnd)$")
        return
    if WinGetMinMax(hwnd) = 1
        return Toast("MAXIMIZED", "Un-maximize the window first to move it", Clr.dim)
    WinGetPos(&wx, &wy, , , hwnd)
    while GetKeyState("LButton", "P") {
        MouseGetPos(&x, &y)
        try WinMove(wx + x - mx, wy + y - my, , , hwnd)
        catch TargetError
            return                            ; intentional: the window closed mid-drag
        catch as e
            return Toast("CAN'T MOVE THIS WINDOW", e.Message, Clr.warn)
        Sleep(10)
    }
}

; ==== SPOTIFY: BOOKMARK =========================================================
; Saves the song and the moment you are at (the hub server keeps the list, see the
; Bookmarks card in the Spotify tab, where you can add a note and jump back).
SpotMark() {
    SetTimer(SpotMarkRun, -10)
}

SpotMarkRun() {
    if !SpotWin()
        return Toast("SPOTIFY ISN'T OPEN", "Start Spotify first", Clr.warn)
    s := SpotState()
    song := s["song"] != "" ? s["song"] "  ·  " s["artist"] : "Current song"
    done := "", t := 0
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(500, 500, 4000, 4000)
        r.Open("POST", "http://127.0.0.1:" WebPort "/api/spotify/bookmark", false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.SetRequestHeader("Content-Type", "application/json")
        r.Send("{}")
        if r.Status = 200 && RegExMatch(r.ResponseText, '"done"\s*:\s*"(\w+)"', &m) {
            done := m[1]
            if RegExMatch(r.ResponseText, '"t"\s*:\s*([\d.]+)', &m2)
                t := Floor(Number(m2[1]))
        }
    } catch {
        ; intentional: hub server not running or slow; the toast below says so
        done := ""
    }
    if done = "added"
        return Toast("BOOKMARKED  " Floor(t / 60) ":" Format("{:02}", Mod(t, 60)), song, Clr.ok)
    if done = "nosong"
        return Toast("NOTHING PLAYING", "Play a song first", Clr.warn)
    Toast("COULDN'T BOOKMARK", "The hub server isn't running", Clr.warn)
}

; ==== SPOTIFY: MUTE / UNMUTE ====================================================
; Sets Spotify's volume in the Windows mixer to 0 and remembers it (the music keeps playing).
; Press again and the remembered volume comes back. The hub server does the work.
SpotMuteToggle() {
    SetTimer(SpotMuteRun, -10)
}

SpotMuteRun() {
    if !SpotWin()
        return Toast("SPOTIFY ISN'T OPEN", "Start Spotify first", Clr.warn)
    done := "", vol := 0, prev := 0
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(500, 500, 4000, 4000)
        r.Open("POST", "http://127.0.0.1:" WebPort "/api/spotify/mutetoggle", false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.SetRequestHeader("Content-Type", "application/json")
        r.Send("{}")
        if r.Status = 200 && RegExMatch(r.ResponseText, '"done"\s*:\s*"(\w+)"', &m) {
            done := m[1]
            if RegExMatch(r.ResponseText, '"vol"\s*:\s*(\d+)', &m2)
                vol := Integer(m2[1])
            if RegExMatch(r.ResponseText, '"prev"\s*:\s*(\d+)', &m3)
                prev := Integer(m3[1])
        }
    } catch {
        ; intentional: hub server not running or slow; the toast below says so
        done := ""
    }
    if done = "muted"
        return Toast("SPOTIFY MUTED", "Was at " prev "%. Press again to bring it back", Clr.dim)
    if done = "unmuted"
        return Toast("SPOTIFY VOLUME BACK", vol "%", Clr.ok)
    if done = "nosession"
        return Toast("NO SOUND TO MUTE", "Windows only lists Spotify while it has sound open", Clr.warn)
    Toast("COULDN'T CHANGE THE VOLUME", "The hub server isn't running", Clr.warn)
}

; ==== SPOTIFY: PAUSE WHEN THE PC LOCKS ==========================================
; Win+L (or any lock) pauses Spotify if it is playing. It never resumes by itself.
global SpotLockPause := IniRead(INI, "Spotify", "PauseOnLock", "1") = "1"

SpotLockInit() {
    try DllCall("wtsapi32\WTSRegisterSessionNotification", "Ptr", A_ScriptHwnd, "UInt", 0)   ; 0 = this session only
    OnMessage(0x2B1, SpotSessionChange)                                                       ; WM_WTSSESSION_CHANGE
}

SpotSessionChange(wParam, lParam, msg, hwnd) {
    if wParam = 7 && SpotLockPause                                                            ; 7 = the PC was locked
        SetTimer(SpotPauseForLock, -50)
}

SpotPauseForLock() {
    s := SpotState()
    if s["run"] && s["playing"]
        SpotCmd(14)                                                                           ; play / pause
}

SpotLockSet(on) {
    global SpotLockPause
    SpotLockPause := on
    IniWrite(on ? 1 : 0, INI, "Spotify", "PauseOnLock")
    Toast(on ? "PAUSE ON LOCK ON" : "PAUSE ON LOCK OFF", on ? "Spotify pauses when you lock the PC" : "Spotify keeps playing when you lock the PC", on ? Clr.ok : Clr.dim)
    HubRefresh()
}

; ==== SPOTIFY: COPY LINK =======================================================
; Spotify only exposes the album and artist links of the playing song (no track link),
; so this copies the album link: Discord turns it into a card with the cover.
; Without the hub server it falls back to a Spotify search link for the song.

SpotCopyLink() {
    SetTimer(SpotCopyLinkRun, -10)          ; never block a hub click on the web request
}

SpotCopyLinkRun() {
    s := SpotState()
    if !s["run"]
        return Toast("SPOTIFY ISN'T OPEN", "Start Spotify first", Clr.warn)
    url := ""
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(500, 500, 4000, 4000)
        r.Open("POST", "http://127.0.0.1:" WebPort "/api/spotify/link", false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.SetRequestHeader("Content-Type", "application/json")
        r.Send("{}")
        if r.Status = 200 && RegExMatch(r.ResponseText, '"album"\s*:\s*"(https://open\.spotify\.com/album/\w+)"', &m)
            url := m[1]
    } catch {
        ; intentional: hub server not running; the search link below still points at the song
        url := ""
    }
    if url = "" {
        if s["song"] = ""
            return Toast("NOTHING TO SHARE", "Play a song in Spotify first", Clr.warn)
        url := "https://open.spotify.com/search/" UriEnc(s["song"] " " s["artist"])
    }
    A_Clipboard := url
    Toast("🔗  LINK COPIED", s["song"] != "" ? s["song"] "  ·  " s["artist"] "  (paste it anywhere)" : url, Clr.ok)
}

; percent-encodes text for a URL (UTF-8)
UriEnc(s) {
    buf := Buffer(StrPut(s, "UTF-8"))
    StrPut(s, buf, "UTF-8")
    out := ""
    loop buf.Size - 1 {
        b := NumGet(buf, A_Index - 1, "UChar")
        out .= (b >= 0x30 && b <= 0x39) || (b >= 0x41 && b <= 0x5A) || (b >= 0x61 && b <= 0x7A) || b = 0x2D || b = 0x2E || b = 0x5F || b = 0x7E
            ? Chr(b) : Format("%{:02X}", b)
    }
    return out
}

; ==== STATS: LISTENING + KEYBOARD/MOUSE ========================================
; Listening: every 5 s, if Spotify is playing, the song gets those seconds (and a play
; when it starts). Keyboard/mouse: key presses, clicks and mouse travel, per app.
; Only counts are kept, never which keys. One file per day in nexus_web\data\stats,
; saved every minute and when NEXUS closes; the hub reads them for the stats pages.

global StatsDir := A_ScriptDir "\nexus_web\data\stats"
global LsOn := true, LsDay := "", LsSongs := Map(), LsHours := Map(), LsLastKey := "", LsLastTick := 0
global LsPlays := []          ; song history for today: [start "HH:mm:ss", seconds listened, artist, song]
global InOn := true, InDay := "", InTot := [0, 0, 0.0], InApps := Map(), InApp := "", InHook := 0, InDown := Map()
global InMx := "", InMy := "", StatsDirty := false

StatsStart() {
    global LsOn, InOn
    LsOn := IniRead(INI, "Stats", "Listening", "1") = "1"
    InOn := IniRead(INI, "Stats", "Input", "1") = "1"
    DirCreate(StatsDir)
    StatsDayCheck()
    SetTimer(LsTick, 5000)
    SetTimer(StatsFlush, 60000)
    SetTimer(StatsDayCheck, 30000)
    if InOn
        InStart()
}

StatsSet(which, on) {
    global LsOn, InOn
    StatsFlush()
    if which = "listen" {
        LsOn := on
        IniWrite(on ? 1 : 0, INI, "Stats", "Listening")
    } else {
        InOn := on
        IniWrite(on ? 1 : 0, INI, "Stats", "Input")
        on ? InStart() : InStop()
    }
    Toast(on ? "STATS ON" : "STATS OFF", (which = "listen" ? "Listening stats" : "Keyboard & mouse stats") (on ? " are being recorded" : " are paused"), on ? Clr.ok : Clr.dim)
    HubRefresh()
}

; new day: save yesterday, start (or continue) today's file
StatsDayCheck() {
    global LsDay, InDay, LsSongs, LsHours, InTot, InApps, LsLastKey, LsPlays
    day := FormatTime(, "yyyy-MM-dd")
    if day = LsDay
        return
    if LsDay != ""
        StatsFlush()
    LsDay := day, InDay := day
    LsSongs := Map(), LsHours := Map(), InTot := [0, 0, 0.0], InApps := Map(), LsLastKey := "", LsPlays := []
    StatsLoad(day)
}

; continue today's numbers after a NEXUS restart
StatsLoad(day) {
    global InTot
    f := StatsDir "\listen-" day ".tsv"
    if FileExist(f) {
        loop parse FileRead(f, "UTF-8"), "`n", "`r" {
            p := StrSplit(A_LoopField, "`t")
            if p.Length >= 5 && p[1] = "S"
                LsSongs[p[2] "`t" p[3]] := [Number(p[4]), Integer(p[5])]
            else if p.Length >= 3 && p[1] = "H"
                LsHours[Integer(p[2])] := Number(p[3])
            else if p.Length >= 5 && p[1] = "P"
                LsPlays.Push([p[2], Number(p[3]), p[4], p[5]])
        }
    }
    f := StatsDir "\input-" day ".tsv"
    if FileExist(f) {
        loop parse FileRead(f, "UTF-8"), "`n", "`r" {
            p := StrSplit(A_LoopField, "`t")
            if p.Length >= 4 && p[1] = "T"
                InTot := [Integer(p[2]), Integer(p[3]), Number(p[4])]
            else if p.Length >= 5 && p[1] = "A"
                InApps[p[2]] := [Integer(p[3]), Integer(p[4]), Number(p[5])]
        }
    }
}

StatsClean(s) => Trim(RegExReplace(s, "[`t`r`n]+", " "))

LsTodaySecs() {
    t := 0
    for k, v in LsSongs
        t += v[1]
    return t
}

SpotWebState() {
    global WebPort, WebToken
    try {
        r := ComObject("WinHttp.WinHttpRequest.5.1")
        r.SetTimeouts(250, 250, 1200, 1200)
        r.Open("GET", "http://127.0.0.1:" WebPort "/api/spotify/webnow", false)
        r.SetRequestHeader("X-Nexus-Token", WebToken)
        r.Send()
        if r.Status != 200
            return Map("run", 0, "playing", 0, "artist", "", "song", "")
        j := JsonParse(r.ResponseText)
        return Map("run", j.Has("has") && j["has"] ? 1 : 0, "playing", j.Has("playing") ? j["playing"] : 0,
            "artist", j.Has("artist") ? j["artist"] : "", "song", j.Has("title") ? j["title"] : "")
    } catch {
        return Map("run", 0, "playing", 0, "artist", "", "song", "")
    }
}

LsTick() {
    global LsLastKey, LsLastTick, StatsDirty, SpWebHwnd
    if !LsOn
        return
    s := SpotState()
    ; If the desktop app is idle, fall back to the dedicated NEXUS Spotify Web window.
    if (!s["run"] || !s["playing"]) && SpWebHwnd && DllCall("IsWindow", "Ptr", SpWebHwnd)
        s := SpotWebState()
    if !s["run"] || !s["playing"] || s["song"] = "" {
        LsLastTick := 0                       ; paused: the next playing tick starts fresh
        return
    }
    now := A_TickCount
    dt := LsLastTick ? Min(10, (now - LsLastTick) / 1000) : 5
    LsLastTick := now
    key := StatsClean(s["artist"]) "`t" StatsClean(s["song"])
    if !LsSongs.Has(key)
        LsSongs[key] := [0, 0]
    if key != LsLastKey {                     ; a new song started (pausing and resuming isn't a new play)
        LsSongs[key][2] += 1
        LsLastKey := key
        LsPlays.Push([FormatTime(, "HH:mm:ss"), 0, StatsClean(s["artist"]), StatsClean(s["song"])])
    }
    LsSongs[key][1] += dt
    if LsPlays.Length
        LsPlays[LsPlays.Length][2] += dt
    h := Integer(A_Hour)
    LsHours[h] := (LsHours.Has(h) ? LsHours[h] : 0) + dt
    StatsDirty := true
}

InStart() {
    global InHook, InMx, InMy
    if InHook
        return
    InHook := InputHook("V I L0")             ; V = keys still reach your apps, I = ignore NEXUS's own typing
    InHook.KeyOpt("{All}", "N")
    InHook.OnKeyDown := InKeyDown
    InHook.OnKeyUp := InKeyUp
    InHook.Start()
    for b in ["LButton", "RButton", "MButton", "XButton1", "XButton2"]
        Hotkey("~*" b " Up", InClick, "On")
    MouseGetPos(&InMx, &InMy)
    SetTimer(InMouseTick, 50)
    SetTimer(InAppTick, 1000)
    InAppTick()
}

InStop() {
    global InHook
    if InHook {
        InHook.Stop()
        InHook := 0
    }
    for b in ["LButton", "RButton", "MButton", "XButton1", "XButton2"]
        try Hotkey("~*" b " Up", "Off")
        catch {
            ; intentional: the click counter was never switched on in this run
        }
    SetTimer(InMouseTick, 0)
    SetTimer(InAppTick, 0)
}

InAppTick() {
    global InApp
    try InApp := SessName(WinGetProcessName("A"))
    catch {
        InApp := "Desktop"                    ; intentional: no active window (desktop, lock screen)
    }
}

; APM for the overlay: 60 one-second buckets of key presses + clicks
global ApmRing := [], ApmSec := 0
ApmAdvance() {
    global ApmSec
    now := A_TickCount // 1000
    if ApmRing.Length != 60 {
        ApmRing.Length := 60
        loop 60
            ApmRing[A_Index] := 0
        ApmSec := now
    }
    steps := Min(60, now - ApmSec)
    loop steps                                ; clear the seconds that passed with no input
        ApmRing[Mod(ApmSec + A_Index, 60) + 1] := 0
    ApmSec := now
}
ApmNow() {
    if !InOn
        return 0
    ApmAdvance()
    t := 0
    for v in ApmRing
        t += v
    return t
}

InBump(i, n) {
    global StatsDirty
    if i <= 2 {                               ; keys and clicks count as actions
        ApmAdvance()
        ApmRing[Mod(ApmSec, 60) + 1] += n
    }
    InTot[i] += n
    if !InApps.Has(InApp)
        InApps[InApp] := [0, 0, 0.0]
    InApps[InApp][i] += n
    StatsDirty := true
}

InKeyDown(ih, vk, sc) {
    if InDown.Has(vk)                         ; holding a key repeats it: count the press once
        return
    InDown[vk] := 1
    InBump(1, 1)
}

InKeyUp(ih, vk, sc) {
    if InDown.Has(vk)
        InDown.Delete(vk)
}

InClick(*) => InBump(2, 1)

InMouseTick() {
    global InMx, InMy
    MouseGetPos(&x, &y)
    d := Sqrt((x - InMx) ** 2 + (y - InMy) ** 2)
    InMx := x, InMy := y
    if d > 0 && d < 5000                      ; ignore a jump to another monitor setup
        InBump(3, d)
}

StatsFlush(*) {
    global StatsDirty
    if !StatsDirty || LsDay = ""
        return
    try {
        DirCreate(StatsDir)
        t := ""
        for k, v in LsSongs
            t .= "S`t" k "`t" Round(v[1], 1) "`t" v[2] "`n"
        for h, secs in LsHours
            t .= "H`t" h "`t" Round(secs, 1) "`n"
        for pl in LsPlays
            t .= "P`t" pl[1] "`t" Round(pl[2]) "`t" pl[3] "`t" pl[4] "`n"
        StatsWrite(StatsDir "\listen-" LsDay ".tsv", t)
        t := "T`t" InTot[1] "`t" InTot[2] "`t" Round(InTot[3]) "`nD`t" A_ScreenDPI "`n"
        for app, v in InApps
            t .= "A`t" app "`t" v[1] "`t" v[2] "`t" Round(v[3]) "`n"
        StatsWrite(StatsDir "\input-" InDay ".tsv", t)
        StatsDirty := false
    } catch as e
        Toast("STATS NOT SAVED", e.Message, Clr.warn)
}

; write to a temp file first, so the hub never reads half a file
StatsWrite(path, text) {
    f := FileOpen(path ".tmp", "w", "UTF-8-RAW")
    f.Write(text)
    f.Close()
    FileMove(path ".tmp", path, true)
}

; ==== TIMER / ALARM ===========================================================
; Hotkey -> type a time, Enter, type a name, Enter.
;   18 54            rings at 18:54 (a space works as the colon; 6 30 pm works too)
;   18s  18m  18h    counts down that long;  18m 30s  and  1h 30m 10s  work as well
; When it rings a popup shows the name and the alarm sound repeats until you press OK
; (or +5 min). Timers survive closing NEXUS.
global TimerList := [], TimerRings := [], TimerGui := "", TimerSeq := 0

TimerDur(secs) {
    h := secs // 3600, m := Mod(secs // 60, 60), s := Mod(secs, 60)
    out := (h ? h "h " : "") (m ? m "m " : "") (s ? s "s " : "")
    return Trim(out) != "" ? Trim(out) : "0s"
}

; Returns a Map: ok, msg (what the popup says about it), kind ("clock" or "dur"), due (yyyyMMddHHmmss), label
TimerParse(txt) {
    r := Map("ok", false, "msg", "Type a clock time like 18 54, or a countdown like 18m 30s")
    t := StrLower(Trim(txt))
    if t = ""
        return r
    s := RegExReplace(t, "[+,]", " ")
    ; countdown: 18s, 18m, 18h, 18m 30s, 1h30m ...
    if RegExMatch(s, "\d\s*[hms]") {
        rest := Trim(RegExReplace(s, "(\d+)\s*([hms])[a-z]*", ""))
        if rest != ""
            return (r["msg"] := "Not sure what '" rest "' is. Use numbers with h, m or s", r)
        secs := 0, pos := 1
        while RegExMatch(s, "(\d+)\s*([hms])[a-z]*", &m, pos) {
            secs += Integer(m[1]) * (m[2] = "h" ? 3600 : m[2] = "m" ? 60 : 1)
            pos := m.Pos + m.Len
        }
        if secs < 1 || secs > 604800
            return (r["msg"] := "Pick something between 1 second and 7 days", r)
        due := DateAdd(A_Now, secs, "Seconds")
        r["ok"] := true, r["kind"] := "dur", r["due"] := due, r["label"] := TimerDur(secs)
        r["msg"] := TimerDur(secs) " countdown, rings at " FormatTime(due, "HH:mm:ss")
        return r
    }
    ; clock time: 18 54, 18:54, 1854, 6 30 pm, 5pm
    c := RegExReplace(s, "\s+", " ")
    h := "", mi := 0, ap := ""
    if RegExMatch(c, "^(\d{1,2})[ :.](\d{1,2}) ?(am|pm)?$", &m)
        h := Integer(m[1]), mi := Integer(m[2]), ap := m[3]
    else if RegExMatch(c, "^(\d{1,2})(\d{2}) ?(am|pm)?$", &m)
        h := Integer(m[1]), mi := Integer(m[2]), ap := m[3]
    else if RegExMatch(c, "^(\d{1,2}) ?(am|pm)$", &m)
        h := Integer(m[1]), mi := 0, ap := m[2]
    else if RegExMatch(c, "^\d+$")
        return (r["msg"] := c " what? Type " c "m for minutes, " c "s for seconds, or " c " 30 for a clock time", r)
    else
        return (r["msg"] := "Not a time. Try 18 54, 18m, 30s or 1h 30m", r)
    if ap != "" {
        if h < 1 || h > 12
            return (r["msg"] := "With am / pm the hour is 1 to 12", r)
        h := Mod(h, 12) + (ap = "pm" ? 12 : 0)
    }
    if h > 23 || mi > 59
        return (r["msg"] := "That isn't a time (hours 0-23, minutes 0-59)", r)
    due := FormatTime(A_Now, "yyyyMMdd") Format("{:02}{:02}00", h, mi)
    tomorrow := false
    if DateDiff(due, A_Now, "Seconds") <= 0
        due := DateAdd(due, 1, "Days"), tomorrow := true
    r["ok"] := true, r["kind"] := "clock", r["due"] := due, r["label"] := Format("{:02}:{:02}", h, mi)
    r["msg"] := "Rings at " r["label"] (tomorrow ? " tomorrow" : "") "  (in " TimerDur(DateDiff(due, A_Now, "Seconds")) ")"
    return r
}

TimerOpen() {
    global TimerGui
    if IsObject(TimerGui) {                               ; already open: bring it back
        try {
            TimerGui.Show()
            return
        }
    }
    g := Gui("+AlwaysOnTop +ToolWindow", "NEXUS  ·  Timer")
    TimerGui := g
    g.BackColor := Clr.bg
    g.MarginX := 16, g.MarginY := 14
    g.SetFont("s10 c" Clr.text, "Segoe UI")
    lbl := g.Add("Text", "w360", "When?  Clock time like 18 54, or a countdown like 18m 30s")
    ed := g.Add("Edit", "w360 Background" Clr.panel2)
    hint := g.Add("Text", "w360 h40 c" Clr.dim, "Space works as the colon.  18s, 18m, 18h = seconds, minutes, hours.")
    g.Add("Text", "w360 c" Clr.dim, "Running timers")
    lv := g.Add("ListView", "w360 r4 -Multi Background" Clr.panel2 " c" Clr.text, ["Name", "Rings at", "Left"])
    lv.ModifyCol(1, 150), lv.ModifyCol(2, 100), lv.ModifyCol(3, 90)
    cancelBtn := g.Add("Button", "w130", "Cancel selected")
    go := g.Add("Button", "Default x-300 y-300 w1 h1", "OK")
    st := Map("stage", 1, "ids", [])
    TimerFill(lv, st)
    ed.OnEvent("Change", (*) => TimerPreview(ed, hint, st))
    go.OnEvent("Click", (*) => TimerEnter(g, ed, lbl, hint, st))
    cancelBtn.OnEvent("Click", (*) => TimerCancelRow(lv, st))
    g.OnEvent("Escape", (*) => TimerClose(g))
    g.OnEvent("Close", (*) => TimerClose(g))
    g.Show("w392")
    ed.Focus()
}

TimerClose(g) {
    global TimerGui
    TimerGui := ""
    try g.Destroy()
}

TimerFill(lv, st) {
    global TimerList
    lv.Delete()
    st["ids"] := []
    for t in TimerList {
        left := DateDiff(t.due, A_Now, "Seconds")
        lv.Add(, t.name, (t.kind = "clock" ? t.label : FormatTime(t.due, "HH:mm:ss")), TimerDur(Max(0, left)))
        st["ids"].Push(t.id)
    }
}

TimerCancelRow(lv, st) {
    global TimerList
    row := lv.GetNext()
    if !row
        return
    id := st["ids"][row]
    keep := []
    for t in TimerList
        if t.id != id
            keep.Push(t)
    TimerList := keep
    TimersSave(), TimerKick(), TimerFill(lv, st)
}

TimerPreview(ed, hint, st) {
    if st["stage"] != 1
        return
    r := TimerParse(ed.Value)
    hint.SetFont("c" (r["ok"] ? Clr.ok : (Trim(ed.Value) = "" ? Clr.dim : Clr.warn)))
    hint.Value := r["msg"]
}

TimerEnter(g, ed, lbl, hint, st) {
    if st["stage"] = 1 {
        r := TimerParse(ed.Value)
        if !r["ok"] {
            hint.SetFont("c" Clr.warn)
            hint.Value := r["msg"]
            return
        }
        st["r"] := r, st["stage"] := 2
        lbl.Value := "Name it (Enter to skip):"
        hint.SetFont("c" Clr.ok)
        hint.Value := r["msg"]
        ed.Value := ""
        ed.Focus()
        return
    }
    TimerAdd(st["r"], Trim(ed.Value))
    TimerClose(g)
}

TimerAdd(r, name) {
    global TimerList, TimerSeq
    TimerSeq += 1
    t := {id: A_Now "-" TimerSeq, due: r["due"], kind: r["kind"], label: r["label"], name: (name = "" ? "Timer" : StrReplace(name, "|", "/"))}
    TimerList.Push(t)
    TimersSave(), TimerKick()
    Toast("TIMER SET", t.name "  ·  " (t.kind = "clock" ? "rings at " t.label : t.label " countdown"), Clr.ok)
}

TimerKick() {
    SetTimer(TimerTick, TimerList.Length ? 1000 : 0)
}

TimerTick() {
    global TimerList
    due := [], keep := []
    for t in TimerList {
        if DateDiff(A_Now, t.due, "Seconds") >= 0
            due.Push(t)
        else
            keep.Push(t)
    }
    if due.Length = 0
        return
    TimerList := keep
    TimersSave(), TimerKick()
    for t in due
        TimerRing(t, DateDiff(A_Now, t.due, "Seconds") > 90)       ; more than 90 s late: NEXUS was closed when it was due
}

TimerRing(t, late := false) {
    global TimerRings
    g := Gui("+AlwaysOnTop +ToolWindow", "NEXUS  ·  Timer")
    g.BackColor := Clr.bg
    g.MarginX := 22, g.MarginY := 18
    g.SetFont("s24 bold c" Clr.cyan, "Segoe UI")
    g.Add("Text", "w380 Center", t.name)
    g.SetFont("s11 norm c" Clr.text, "Segoe UI")
    sub := t.kind = "clock" ? "It's " t.label : t.label " is up"
    g.Add("Text", "w380 Center", sub (late ? "  (it was due while NEXUS was closed)" : ""))
    g.SetFont("s10 norm c000000", "Segoe UI")
    ok := g.Add("Button", "Default w120 h34 xp+60 y+16", "OK")
    snooze := g.Add("Button", "w120 h34 x+10 yp", "+5 min")
    ring := {gui: g}
    ok.OnEvent("Click", (*) => TimerRingClose(ring))
    snooze.OnEvent("Click", (*) => (TimerAdd(Map("due", DateAdd(A_Now, 300, "Seconds"), "kind", "dur", "label", "5 min snooze"), t.name), TimerRingClose(ring)))
    g.OnEvent("Close", (*) => TimerRingClose(ring))
    TimerRings.Push(ring)
    g.Show("w424 NoActivate xCenter y" (120 + 50 * (TimerRings.Length - 1)))        ; never grabs your keystrokes
    TimerSound()
    SetTimer(TimerSound, 5000)
}

TimerRingClose(ring) {
    global TimerRings
    keep := []
    for x in TimerRings
        if x != ring
            keep.Push(x)
    TimerRings := keep
    try ring.gui.Destroy()
    if TimerRings.Length = 0 {
        SetTimer(TimerSound, 0)
        try SoundPlay("nexus_stop.none")                    ; a missing file stops a sound that is still playing
    }
}

TimerSound() {
    if TimerRings.Length = 0
        return SetTimer(TimerSound, 0)
    f := A_WinDir "\Media\Alarm01.wav"
    if FileExist(f)
        SoundPlay(f)
    else
        SoundBeep(1100, 300)
}

; saved in the settings file, so timers survive closing NEXUS: key = id, value = due|kind|label|name
TimersSave() {
    try IniDelete(INI, "Timers")
    for t in TimerList
        try IniWrite(t.due "|" t.kind "|" t.label "|" t.name, INI, "Timers", t.id)
}

TimersLoad() {
    global TimerList
    sec := ""
    try sec := IniRead(INI, "Timers")
    for line in StrSplit(sec, "`n", "`r") {
        p := InStr(line, "=")
        if !p
            continue
        f := StrSplit(SubStr(line, p + 1), "|", , 4)
        if f.Length < 4 || !RegExMatch(f[1], "^\d{14}$")
            continue
        TimerList.Push({id: SubStr(line, 1, p - 1), due: f[1], kind: f[2], label: f[3], name: f[4]})
    }
    TimerKick()
}

; ==== STARTUP ================================================================

; dark scrollbars, menus and tray menu
try {
    ux := DllCall("GetModuleHandle", "Str", "uxtheme", "Ptr")
    if !ux
        ux := DllCall("LoadLibrary", "Str", "uxtheme", "Ptr")
    DllCall(DllCall("GetProcAddress", "Ptr", ux, "Ptr", 135, "Ptr"), "Int", 2)
    DllCall(DllCall("GetProcAddress", "Ptr", ux, "Ptr", 136, "Ptr"))
}

Thread("Interrupt", 0)            ; never ignore messages from the hub, not even for a moment
LoadSettings()
; restart elevated if "always start as admin" is on (needed for per-app FPS)
if AlwaysAdmin && !A_IsAdmin && !InStr(DllCall("GetCommandLine", "Str"), " /restart") {
    if NxAdminViaTask()            ; admin task set up: no Windows prompt
        ExitApp()
    try {
        Run('*RunAs "' A_AhkPath '" /restart "' A_ScriptFullPath '"')
        ExitApp()
    }
}
; running as admin: make sure the no-prompt task exists and points here (or remove it if the option is off)
if A_IsAdmin {
    if AlwaysAdmin && !NxAdminTaskOk()
        NxAdminTaskMake()
    else if !AlwaysAdmin
        NxAdminTaskDelete()
}
ApplyTheme(ThemeName)
LoadSnips()
SessLoad()
CleanInit()
for a in Actions
    ApplyHotkey(a)
ApplySnips()
SaveSettings()

WebLoadSettings(), WebPy := WebFindPython(), WebEdge := WebFindEdge()
if BootOn && !WebUse()
    BootScreen()                   ; fallback; normally the boot animation plays inside the hub

if !Master
    Suspend(true)
if OvOn
    OverlayShow()
if SortOn
    SetTimer(SorterTick, 5000)
SetTimer(SessTick, 5000)
RecapStart()
SetTimer(() => (!WhOn && VJoyAuto() && VJoyPower(false)), -6000)        ; make sure vJoy's virtual controller is off while the wheel is off
GreetStart()
SetTimer(SessSave, 60000)
SetTimer(HubLiveTick, 1000)
StatsStart()
SpotLockInit()
TimersLoad()
OnExit((reason, *) => (StatsFlush(), HubSavePos(), SessSave(), UnpinAll(), GhostResetQuiet(), WheelStop(), RecapFlush(), PmStop(true), WebStop(reason), 0))
SetTimer(TrayStatus, 2000)

; tray tooltip shows what's on
TrayStatus() {
    t := "NEXUS  ·  " (Master ? "online" : "KEYBINDS OFF")
    if OvOn
        t .= "`noverlay on"
    if AfkOn
        t .= "`nanti-afk on (" AfkTarget ")"
    if Ghosts.Count
        t .= "`n" Ghosts.Count " app(s) locked"
    if SortOn
        t .= "`nauto-sort on"
    b := BinTrayUpdate()
    if b[1]
        t .= "`nrecycle bin: " b[1] " items (" BinSizeTxt(b[2]) ")"
    A_IconTip := SubStr(t, 1, 127)
}

A_IconTip := "NEXUS control hub"
A_TrayMenu.Delete()
A_TrayMenu.Add("Open hub", (*) => ShowHub())
A_TrayMenu.Add("Reset lock (unlock all apps)", (*) => GhostResetAll())
A_TrayMenu.Add("Master switch on / off", (*) => ToggleMaster())
A_TrayMenu.Add("Hub without Chrome's top bar", ToggleWebFrame)
if WebFrameOn
    A_TrayMenu.Check("Hub without Chrome's top bar")
A_TrayMenu.Add()
A_TrayMenu.Add(BinMenu, BinOpen)
A_TrayMenu.Add("Empty recycle bin…", BinEmpty)
BinTrayUpdate()
A_TrayMenu.Add()
A_TrayMenu.Add("Reload", (*) => Reload())
A_TrayMenu.Add("Exit", (*) => ExitApp())
A_TrayMenu.Default := "Open hub"
A_TrayMenu.ClickCount := 1          ; single-click the tray icon opens the hub

OnMessage(0x201, SnipBarDown)
OnMessage(0x200, SnipBarMove)
ComputeHubScale()
BuildHub()
ExtrasStart()
WebStart()
; Reuse an existing NEXUS app window instead of closing it and racing a new
; Chromium launch. WebShow activates the existing window and refreshes its state.
WebWasOpen := WebUse() && !!WebWin()
if WebUse() && (BootOn || StartHub || WebWasOpen)
    WebShow("", BootOn)            ; boot animation plays in the hub; it hides itself after if "open hub on start" is off
else if StartHub
    ShowHub()
Toast("NEXUS ONLINE", "Hub: " PrettyKey(ActionById("hub").key) "   ·   Master: " PrettyKey(ActionById("master").key), Clr.ok)

ToggleWebFrame(name, *) {
    global WebFrameOn
    WebFrameOn := !WebFrameOn
    IniWrite(WebFrameOn ? 1 : 0, INI, "Hub", "NoChromeBar")
    WebFrameOn ? A_TrayMenu.Check(name) : A_TrayMenu.Uncheck(name)
    Toast(WebFrameOn ? "HUB: NO TOP BAR" : "HUB: NORMAL WINDOW", WebFrameOn ? "Chrome's top bar is hidden" : "Chrome's own window and top bar are back", Clr.cyan)
}

