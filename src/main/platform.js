'use strict';
// 운영체제마다 다른 일: 클립보드 변화 감지, 붙여넣기/복사 키 보내기,
// 파일 복사·붙여넣기, 화면 캡처, 오른쪽 클릭 메뉴 등록.

const { clipboard, shell } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { fileURLToPath } = require('url');
const crypto = require('crypto');

const hash = (d) => crypto.createHash('sha1').update(d).digest('hex');

const IS_WIN = process.platform === 'win32';
const IS_MAC = process.platform === 'darwin';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 15000, windowsHide: true, ...opts }, (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), err });
    });
  });
}

// ===================== Windows =====================
// PowerShell을 하나 켜두고 명령을 주고받는다(매번 새로 켜면 느리다).
const WIN_HELPER = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class LuluW {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
}
"@
# 창 목록 기능은 따로 불러온다. 실패해도 붙여넣기 같은 기본 기능은 그대로 쓰도록.
$winApi = $true
try {
Add-Type @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class LuluWin { public long H; public string T; public uint P; public bool M; }
public static class LuluWins {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr h, bool alt);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr h, int i);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);

  // 작업 표시줄에 보이는 창만 고른다(숨은 창, 도구 창, 딸린 창은 뺀다).
  public static List<LuluWin> List() {
    var res = new List<LuluWin>();
    EnumWindows(delegate (IntPtr h, IntPtr l) {
      if (!IsWindowVisible(h)) return true;
      int len = GetWindowTextLength(h);
      if (len == 0) return true;
      if (GetWindow(h, 4) != IntPtr.Zero) return true;
      long ex = GetWindowLongPtr(h, -20).ToInt64();
      if ((ex & 0x80) != 0) return true;
      int cloaked = 0;
      DwmGetWindowAttribute(h, 14, out cloaked, 4);
      if (cloaked != 0) return true;
      var sb = new StringBuilder(len + 1);
      GetWindowText(h, sb, sb.Capacity);
      uint pid;
      GetWindowThreadProcessId(h, out pid);
      var w = new LuluWin();
      w.H = h.ToInt64(); w.T = sb.ToString(); w.P = pid; w.M = IsIconic(h);
      res.Add(w);
      return true;
    }, IntPtr.Zero);
    return res;
  }

  // 창을 앞으로 가져온다. Windows는 다른 프로그램이 창을 앞으로 가져오는 걸 막을 때가 있어서 몇 가지 방법을 차례로 쓴다.
  public static bool Activate(long hv) {
    IntPtr h = new IntPtr(hv);
    if (!IsWindow(h)) return false;
    if (IsIconic(h)) ShowWindow(h, 9);
    if (SetForegroundWindow(h) && GetForegroundWindow() == h) return true;
    keybd_event(0xFC, 0, 0, UIntPtr.Zero);
    keybd_event(0xFC, 0, 2, UIntPtr.Zero);
    if (SetForegroundWindow(h) && GetForegroundWindow() == h) return true;
    SwitchToThisWindow(h, true);
    BringWindowToTop(h);
    return GetForegroundWindow() == h;
  }
}
"@
} catch { $winApi = $false; [Console]::Error.WriteLine("window api: " + $_.Exception.Message) }
$saved = [IntPtr]::Zero
function Wait-Modifiers {
  # 단축키로 부른 경우, 손가락이 Ctrl/Shift/Alt에서 떨어질 때까지 잠깐 기다린다.
  for ($i = 0; $i -lt 40; $i++) {
    $held = $false
    foreach ($m in 0x10,0x11,0x12,0x5B,0x5C) { if ([LuluW]::GetAsyncKeyState($m) -band 0x8000) { $held = $true } }
    if (-not $held) { return }
    Start-Sleep -Milliseconds 25
  }
}
function Send-CtrlKey([byte]$key) {
  Wait-Modifiers
  [LuluW]::keybd_event(0x11, 0, 0, [UIntPtr]::Zero)
  [LuluW]::keybd_event($key, 0, 0, [UIntPtr]::Zero)
  [LuluW]::keybd_event($key, 0, 2, [UIntPtr]::Zero)
  [LuluW]::keybd_event(0x11, 0, 2, [UIntPtr]::Zero)
}
function B64([string]$s) { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($s)) }
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $parts = $line.Split(' ', 3)
  $id = $parts[0]; $cmd = $parts[1]
  $arg = ''; if ($parts.Length -gt 2) { $arg = $parts[2] }
  $out = ''
  try {
    switch ($cmd) {
      'paste' { Send-CtrlKey 0x56 }
      'copy' { Send-CtrlKey 0x43 }
      'seq' { $out = [string][LuluW]::GetClipboardSequenceNumber() }
      'fgsave' { $saved = [LuluW]::GetForegroundWindow() }
      'fgrestore' {
        if ($saved -ne [IntPtr]::Zero -and [LuluW]::IsWindow($saved)) {
          if ($winApi) { [void][LuluWins]::Activate($saved.ToInt64()) }
          else {
            [LuluW]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
            [LuluW]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
            [void][LuluW]::SetForegroundWindow($saved)
          }
        }
      }
      'windows' {
        if (-not $winApi) { throw '창 목록 기능을 불러오지 못했어요.' }
        $wins = [LuluWins]::List()
        $pids = @($wins | ForEach-Object { [int]$_.P } | Sort-Object -Unique)
        $procs = @{}
        $plist = @()
        if ($pids.Count -gt 0) { $plist = @(Get-Process -Id $pids -ErrorAction SilentlyContinue) }
        foreach ($p in $plist) {
          $d = ''
          try { $d = $p.MainModule.FileVersionInfo.FileDescription } catch {}
          $procs[[int]$p.Id] = @{ n = $p.ProcessName; d = $d }
        }
        $arr = @($wins | ForEach-Object {
          $info = $procs[[int]$_.P]
          $n = ''; $d = ''
          if ($info) { $n = $info.n; $d = $info.d }
          [pscustomobject]@{ h = [string]$_.H; t = $_.T; p = [int]$_.P; n = $n; d = $d; m = $_.M }
        })
        $out = B64 (ConvertTo-Json -InputObject $arr -Compress -Depth 3)
      }
      'activate' {
        if (-not $winApi) { throw '창 목록 기능을 불러오지 못했어요.' }
        $out = [string][LuluWins]::Activate([long]$arg)
      }
      'files' {
        $list = @([System.Windows.Forms.Clipboard]::GetFileDropList())
        $out = B64 (ConvertTo-Json -InputObject $list -Compress)
      }
      'setfiles' {
        $json = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($arg))
        $sc = New-Object System.Collections.Specialized.StringCollection
        foreach ($p in @(ConvertFrom-Json $json)) { [void]$sc.Add([string]$p) }
        [System.Windows.Forms.Clipboard]::SetFileDropList($sc)
      }
      'ping' { $out = 'pong' }
    }
    [Console]::Out.WriteLine("$id OK $out")
  } catch {
    [Console]::Out.WriteLine("$id ERR " + (B64 $_.Exception.Message))
  }
  [Console]::Out.Flush()
}
`;

class WinHelper {
  constructor(dir, log = () => {}) {
    this.dir = dir;
    this.log = log;
    this.lastError = '';
    this.n = 0;
    this.pending = new Map();
    this.buf = '';
    this.proc = null;
  }

  start() {
    const file = path.join(this.dir, 'lulu-helper.ps1');
    // BOM을 붙여야 Windows PowerShell 5.1이 한글을 제대로 읽는다.
    fs.writeFileSync(file, '\ufeff' + WIN_HELPER, 'utf8');
    this.proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-STA', '-File', file],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }
    );
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk) => {
      this.buf += chunk;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        const [rid, status, payload = ''] = line.split(' ');
        const p = this.pending.get(rid);
        if (!p) continue;
        this.pending.delete(rid);
        if (status === 'OK') p.resolve(payload);
        else {
          const msg = Buffer.from(payload, 'base64').toString('utf8');
          this.lastError = msg;
          this.log('helper error', msg);
          p.reject(new Error(msg));
        }
      }
    });
    this.proc.stderr.on('data', (d) => {
      this.lastError = String(d).trim().slice(0, 500);
      this.log('helper stderr', this.lastError);
    });
    this.proc.on('error', (e) => {
      this.lastError = e.message;
      this.log('helper spawn error', e.message);
    });
    this.proc.on('exit', (code) => {
      this.log('helper exit', code);
      for (const p of this.pending.values()) p.reject(new Error('helper exited'));
      this.pending.clear();
      this.proc = null;
    });
  }

  req(cmd, arg = '', timeout = 5000) {
    if (!this.proc) this.start();
    const rid = String(++this.n);
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(rid);
        reject(new Error('helper timeout: ' + cmd));
      }, timeout);
      this.pending.set(rid, {
        resolve: (v) => (clearTimeout(t), resolve(v)),
        reject: (e) => (clearTimeout(t), reject(e)),
      });
      this.proc.stdin.write(`${rid} ${cmd}${arg ? ' ' + arg : ''}\n`);
    });
  }

  stop() {
    try {
      this.proc && this.proc.kill();
    } catch {}
  }
}

// ===================== macOS =====================
// 단축키를 누르던 손가락이 떨어질 때까지 기다렸다가 Cmd+키를 보낸다.
// 한글 입력 상태에서도 되도록 글자 대신 키 번호(V=9, C=8)를 쓴다.
const macKeyScript = (keyCode) => `
ObjC.import('AppKit');
var t = 0;
while (($.NSEvent.modifierFlags & 0x1E0000) && t < 40) { delay(0.025); t++; }
Application('System Events').keyCode(${keyCode}, { using: 'command down' });
`;

function plistEscape(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function plistUnescape(s) {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}


// 창 목록에 보여줄 앱 이름
const APP_NAMES = {
  chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', whale: '웨일',
  winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', outlook: 'Outlook', onenote: 'OneNote',
  hwp: '한글', hword: '한글', hcell: '한셀', hshow: '한쇼',
  powershell: 'PowerShell', pwsh: 'PowerShell', cmd: '명령 프롬프트', windowsterminal: '터미널', wt: '터미널',
  explorer: '파일 탐색기', notepad: '메모장', code: 'VS Code', claude: 'Claude', kakaotalk: '카카오톡',
  slack: 'Slack', notion: 'Notion', acrobat: 'Acrobat', acrord32: 'Acrobat',
};
function appLabel(proc, desc) {
  const key = String(proc || '').toLowerCase();
  if (APP_NAMES[key]) return APP_NAMES[key];
  if (desc && desc.length <= 30) return desc;
  return proc || '기타';
}

// macOS: 보이는 앱들의 창 목록 (손쉬운 사용 권한 필요)
const MAC_LIST = `
var se = Application('System Events');
var out = [];
var procs = se.processes.whose({ backgroundOnly: false })();
for (var p of procs) {
  var name = p.name();
  var wins = [];
  try { wins = p.windows(); } catch (e) {}
  for (var i = 0; i < wins.length; i++) {
    var w = wins[i], t = '', m = false;
    try { t = w.name() || ''; } catch (e) {}
    try { m = w.attributes.byName('AXMinimized').value(); } catch (e) {}
    if (t) out.push({ app: name, i: i, title: t, m: m });
  }
}
JSON.stringify(out);
`;
const macActivate = (app, i, title) => `
var se = Application('System Events');
var p = se.processes.byName(${JSON.stringify(app)});
var wins = p.windows();
var w = null;
for (var k = 0; k < wins.length; k++) { try { if (wins[k].name() === ${JSON.stringify(title)}) { w = wins[k]; break; } } catch (e) {} }
if (!w && wins.length > ${i}) w = wins[${i}];
p.frontmost = true;
if (w) {
  try { if (w.attributes.byName('AXMinimized').value()) w.attributes.byName('AXMinimized').value = false; } catch (e) {}
  try { w.actions.byName('AXRaise').perform(); } catch (e) {}
}
`;

// ===================== 공통 =====================
class Platform {
  constructor(userDir, log = () => {}) {
    this.userDir = userDir;
    this.log = log;
    this.status = { running: false, lastPoll: 0, lastChange: 0, error: '' };
    this.name = IS_WIN ? 'win' : IS_MAC ? 'mac' : 'linux';
    this.win = IS_WIN ? new WinHelper(userDir, log) : null;
    this.watchProc = null;
    this.timer = null;
  }

  // 클립보드가 바뀔 때마다 onChange를 부른다.
  // 바깥 프로그램(PowerShell, osascript)에 기대지 않고 앱 안에서 직접 살펴본다.
  // 회사 보안 프로그램이 PowerShell을 막아도 자동 담기는 되도록.
  startWatcher(onChange) {
    let last = null;
    this.status = { running: true, lastPoll: 0, lastChange: 0, error: '' };
    const poll = () => {
      try {
        const s = this.signature();
        this.status.lastPoll = Date.now();
        this.status.error = '';
        if (last !== null && s !== last) {
          this.status.lastChange = Date.now();
          onChange();
        }
        last = s;
      } catch (e) {
        this.status.error = String(e && e.message ? e.message : e);
        this.log('watch error', this.status.error);
      }
    };
    poll();
    this.timer = setInterval(poll, 400);
  }

  // 클립보드 내용을 짧게 요약한 값. 이 값이 바뀌면 새로 복사한 것으로 본다.
  signature() {
    const formats = clipboard.availableFormats();
    const text = clipboard.readText();
    let sig = formats.join(',') + '|' + text.length + ':' + hash(text);
    if (IS_WIN) sig += '|' + clipboard.readBuffer('FileNameW').toString('hex');
    else if (IS_MAC) sig += '|' + clipboard.read('public.file-url');
    else sig += '|' + clipboard.read('text/uri-list');
    if (!text && formats.some((f) => f.startsWith('image/'))) {
      const img = clipboard.readImage();
      if (!img.isEmpty()) {
        const { width, height } = img.getSize();
        // 큰 그림은 가운데 일부만 비교한다(매번 전체를 읽으면 무겁다).
        const part =
          width * height <= 2000000
            ? img.toBitmap()
            : img.crop({ x: Math.floor(width / 2) - 64, y: Math.floor(height / 2) - 64, width: 128, height: 128 }).toBitmap();
        sig += `|${width}x${height}:${hash(part)}`;
      }
    }
    return sig;
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    clearInterval(this.timer);
    try {
      this.watchProc && this.watchProc.kill();
    } catch {}
    this.win && this.win.stop();
  }

  // 비밀번호 관리자처럼 "기록하지 말라"고 표시한 복사인지
  isConcealed() {
    try {
      if (IS_MAC) {
        return ['org.nspasteboard.ConcealedType', 'org.nspasteboard.TransientType', 'org.nspasteboard.AutoGeneratedType'].some(
          (t) => clipboard.has(t)
        );
      }
      if (IS_WIN) {
        if (clipboard.readBuffer('ExcludeClipboardContentFromMonitorProcessing').length > 0) return true;
        if (clipboard.readBuffer('Clipboard Viewer Ignore').length > 0) return true;
        const b = clipboard.readBuffer('CanIncludeInClipboardHistory');
        if (b.length >= 4 && b.readUInt32LE(0) === 0) return true;
      }
    } catch {}
    return false;
  }

  // 클립보드에 있는 파일 경로들
  async readFiles() {
    try {
      if (IS_WIN) {
        const one = clipboard.readBuffer('FileNameW');
        if (!one.length) return [];
        try {
          const b64 = await this.win.req('files');
          const list = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
          const arr = (Array.isArray(list) ? list : [list]).filter(Boolean).map(String);
          if (arr.length) return arr;
        } catch {}
        return [one.toString('utf16le').replace(/\0+$/, '')].filter(Boolean);
      }
      if (IS_MAC) {
        const plist = clipboard.read('NSFilenamesPboardType');
        if (plist) {
          const arr = [...plist.matchAll(/<string>([\s\S]*?)<\/string>/g)].map((m) => plistUnescape(m[1]));
          if (arr.length) return arr;
        }
        const url = clipboard.read('public.file-url');
        if (url && url.startsWith('file://')) return [fileURLToPath(url)];
        return [];
      }
      const uris = clipboard.read('text/uri-list');
      if (uris) {
        return uris
          .split(/\r?\n/)
          .filter((u) => u.startsWith('file://'))
          .map((u) => fileURLToPath(u));
      }
    } catch (e) {
      console.error('readFiles', e);
    }
    return [];
  }

  async writeFiles(paths) {
    if (IS_WIN) {
      const b64 = Buffer.from(JSON.stringify(paths), 'utf8').toString('base64');
      await this.win.req('setfiles', b64);
      return;
    }
    if (IS_MAC) {
      const plist =
        '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><array>' +
        paths.map((p) => `<string>${plistEscape(p)}</string>`).join('') +
        '</array></plist>';
      clipboard.writeBuffer('NSFilenamesPboardType', Buffer.from(plist, 'utf8'));
      return;
    }
    clipboard.write({ text: paths.join('\n') });
  }

  // 지금 앞에 있는 창에 붙여넣기 키 보내기. 성공 여부를 돌려준다.
  async sendPaste() {
    return this.sendKey('paste');
  }
  async sendCopy() {
    return this.sendKey('copy');
  }

  async sendKey(which) {
    if (IS_WIN) {
      try {
        await this.win.req(which);
        return true;
      } catch (e) {
        console.error(e);
        return false;
      }
    }
    if (IS_MAC) {
      const r = await run('osascript', ['-l', 'JavaScript', '-e', macKeyScript(which === 'paste' ? 9 : 8)]);
      if (!r.ok) console.error(r.stderr);
      return r.ok;
    }
    const r = await run('xdotool', ['key', '--clearmodifiers', which === 'paste' ? 'ctrl+v' : 'ctrl+c']);
    return r.ok;
  }

  // Windows: 막대를 누르기 전에 쓰던 창을 기억했다가 되돌린다.
  async rememberForeground() {
    if (IS_WIN) await this.win.req('fgsave').catch(() => {});
  }
  async restoreForeground() {
    if (IS_WIN) await this.win.req('fgrestore').catch(() => {});
  }

  // ---------- 열려 있는 창 ----------
  // [{ id, title, app, minimized }] 를 돌려준다. id는 이번 실행 동안만 쓰는 값.
  async listWindows() {
    if (process.env.LULU_FAKE_WINDOWS) return JSON.parse(process.env.LULU_FAKE_WINDOWS);
    if (IS_WIN) {
      const b64 = await this.win.req('windows', '', 10000);
      const raw = JSON.parse(Buffer.from(b64, 'base64').toString('utf8') || '[]');
      const arr = Array.isArray(raw) ? raw : [raw];
      return arr
        .filter((w) => w && w.t && Number(w.p) !== process.pid && w.n !== 'LuluPaste')
        .map((w) => ({
          id: String(w.h),
          title: w.t,
          app: appLabel(w.n, w.d),
          proc: String(w.n || '').toLowerCase(),
          minimized: !!w.m,
        }));
    }
    if (IS_MAC) {
      const r = await run('osascript', ['-l', 'JavaScript', '-e', MAC_LIST], { timeout: 15000 });
      if (!r.ok) throw new Error(r.stderr.trim() || '창 목록을 읽지 못했어요');
      const arr = JSON.parse(r.stdout || '[]');
      return arr
        .filter((w) => w.app !== 'LuluPaste' && w.title)
        .map((w) => ({ id: `${w.app}\u0000${w.i}\u0000${w.title}`, title: w.title, app: w.app, proc: w.app.toLowerCase(), minimized: !!w.m }));
    }
    const r = await run('wmctrl', ['-l']);
    if (!r.ok) return [];
    return r.stdout
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const m = l.match(/^(\S+)\s+\S+\s+\S+\s+(.*)$/);
        return m && { id: m[1], title: m[2], app: '', proc: '', minimized: false };
      })
      .filter(Boolean);
  }

  async activateWindow(id) {
    if (IS_WIN) return (await this.win.req('activate', String(id))) === 'True';
    if (IS_MAC) {
      const [app, i, title] = String(id).split('\u0000');
      const r = await run('osascript', ['-l', 'JavaScript', '-e', macActivate(app, Number(i), title)]);
      if (!r.ok) throw new Error(r.stderr.trim());
      return true;
    }
    const r = await run('wmctrl', ['-i', '-a', String(id)]);
    return r.ok;
  }

  // 마우스로 영역을 고르는 화면 캡처. 결과는 클립보드로 들어오고, 감시가 바구니에 담는다.
  async screenshot() {
    if (IS_MAC) {
      spawn('screencapture', ['-i', '-c'], { detached: true, stdio: 'ignore' }).unref();
      return true;
    }
    if (IS_WIN) {
      await shell.openExternal('ms-screenclip:').catch(() => {});
      return true;
    }
    const r = await run('gnome-screenshot', ['-a', '-c']);
    return r.ok;
  }

  // ---------- 오른쪽 클릭 메뉴 ----------
  launchCommand(appPath, isPackaged) {
    const exe = process.execPath;
    return isPackaged ? `"${exe}"` : `"${exe}" "${appPath}"`;
  }

  async installContextMenu({ appPath, isPackaged, inboxDir, bundleId }) {
    if (IS_WIN) {
      const base = this.launchCommand(appPath, isPackaged);
      const label = 'LuluPaste 바구니에 담기';
      for (const root of ['HKCU\\Software\\Classes\\*\\shell\\LuluPaste', 'HKCU\\Software\\Classes\\Directory\\shell\\LuluPaste']) {
        const steps = [
          ['add', root, '/ve', '/d', label, '/f'],
          ['add', root, '/v', 'Icon', '/d', `"${process.execPath}"`, '/f'],
          ['add', root, '/v', 'MultiSelectModel', '/d', 'Player', '/f'],
          ['add', root + '\\command', '/ve', '/d', `${base} --lulu-add "%1"`, '/f'],
        ];
        for (const args of steps) {
          const r = await run('reg', args);
          if (!r.ok) return { ok: false, message: r.stderr || String(r.err) };
        }
      }
      return { ok: true, message: '탐색기 오른쪽 클릭 메뉴에 넣었어요. Windows 11은 「더 많은 옵션 표시」 안에 있어요.' };
    }
    if (IS_MAC) {
      return require('./macservices').install({ inboxDir, bundleId });
    }
    return { ok: false, message: '이 운영체제에서는 지원하지 않아요.' };
  }

  async uninstallContextMenu() {
    if (IS_WIN) {
      for (const root of ['HKCU\\Software\\Classes\\*\\shell\\LuluPaste', 'HKCU\\Software\\Classes\\Directory\\shell\\LuluPaste']) {
        await run('reg', ['delete', root, '/f']);
      }
      return { ok: true, message: '오른쪽 클릭 메뉴에서 뺐어요.' };
    }
    if (IS_MAC) return require('./macservices').uninstall();
    return { ok: false, message: '이 운영체제에서는 지원하지 않아요.' };
  }
}

module.exports = { Platform, IS_WIN, IS_MAC, sleep };
