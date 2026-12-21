'use strict';
// macOS: Finder 오른쪽 클릭 → 빠른 동작, 그리고 모든 앱의 오른쪽 클릭 → 서비스에
// 「LuluPaste 바구니에 담기」를 넣는다. ~/Library/Services 에 Automator 작업흐름을 만든다.
// 작업흐름은 받은 파일 경로나 글을 inbox 폴더에 파일로 남기고 앱을 깨우기만 한다.

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

const SERVICES_DIR = path.join(os.homedir(), 'Library', 'Services');
const FILES_NAME = 'LuluPaste 바구니에 담기.workflow';
const TEXT_NAME = 'LuluPaste 바구니에 글 담기.workflow';

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function shQuote(s) {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

function infoPlist(menuName, kind) {
  const send =
    kind === 'files'
      ? '<key>NSSendFileTypes</key><array><string>public.item</string></array>'
      : '<key>NSSendTypes</key><array><string>public.utf8-plain-text</string></array>';
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>NSServices</key>
  <array>
    <dict>
      <key>NSMenuItem</key>
      <dict><key>default</key><string>${esc(menuName)}</string></dict>
      <key>NSMessage</key>
      <string>runWorkflowAsService</string>
      ${send}
    </dict>
  </array>
</dict>
</plist>
`;
}

function documentWflow(command, kind) {
  const inputType = kind === 'files' ? 'com.apple.Automator.fileSystemObject' : 'com.apple.Automator.text';
  const accepts = kind === 'files' ? 'com.apple.cocoa.path' : 'com.apple.cocoa.string';
  // inputMethod: 0 = 표준 입력으로, 1 = 인자로
  const inputMethod = kind === 'files' ? 1 : 0;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>AMApplicationBuild</key><string>523</string>
  <key>AMApplicationVersion</key><string>2.10</string>
  <key>AMDocumentVersion</key><string>2</string>
  <key>actions</key>
  <array>
    <dict>
      <key>action</key>
      <dict>
        <key>AMAccepts</key>
        <dict>
          <key>Container</key><string>List</string>
          <key>Optional</key><true/>
          <key>Types</key><array><string>${accepts}</string></array>
        </dict>
        <key>AMActionVersion</key><string>2.0.3</string>
        <key>AMApplication</key><array><string>Automator</string></array>
        <key>AMParameterProperties</key>
        <dict>
          <key>COMMAND_STRING</key><dict/>
          <key>CheckedForUserDefaultShell</key><dict/>
          <key>inputMethod</key><dict/>
          <key>shell</key><dict/>
          <key>source</key><dict/>
        </dict>
        <key>AMProvides</key>
        <dict>
          <key>Container</key><string>List</string>
          <key>Types</key><array><string>com.apple.cocoa.string</string></array>
        </dict>
        <key>ActionBundlePath</key><string>/System/Library/Automator/Run Shell Script.action</string>
        <key>ActionName</key><string>Run Shell Script</string>
        <key>ActionParameters</key>
        <dict>
          <key>COMMAND_STRING</key><string>${esc(command)}</string>
          <key>CheckedForUserDefaultShell</key><true/>
          <key>inputMethod</key><integer>${inputMethod}</integer>
          <key>shell</key><string>/bin/bash</string>
          <key>source</key><string></string>
        </dict>
        <key>BundleIdentifier</key><string>com.apple.RunShellScript</string>
        <key>CFBundleVersion</key><string>2.0.3</string>
        <key>CanShowSelectedItemsWhenRun</key><false/>
        <key>CanShowWhenRun</key><true/>
        <key>Category</key><array><string>AMCategoryUtilities</string></array>
        <key>Class Name</key><string>RunShellScriptAction</string>
        <key>InputUUID</key><string>6E7B2F2C-0B3A-4F4B-9C1E-1A1B2C3D4E01</string>
        <key>Keywords</key><array><string>Shell</string><string>Script</string></array>
        <key>OutputUUID</key><string>6E7B2F2C-0B3A-4F4B-9C1E-1A1B2C3D4E02</string>
        <key>UUID</key><string>6E7B2F2C-0B3A-4F4B-9C1E-1A1B2C3D4E03</string>
        <key>UnlocalizedApplications</key><array><string>Automator</string></array>
        <key>arguments</key><dict/>
        <key>isViewVisible</key><true/>
        <key>location</key><string>300:300</string>
        <key>nibPath</key><string>/System/Library/Automator/Run Shell Script.action/Contents/Resources/Base.lproj/main.nib</string>
      </dict>
      <key>isViewVisible</key><true/>
    </dict>
  </array>
  <key>connectors</key><dict/>
  <key>workflowMetaData</key>
  <dict>
    <key>serviceInputTypeIdentifier</key><string>${inputType}</string>
    <key>serviceOutputTypeIdentifier</key><string>com.apple.Automator.nothing</string>
    <key>serviceProcessesInput</key><integer>0</integer>
    <key>workflowTypeIdentifier</key><string>com.apple.Automator.servicesMenu</string>
  </dict>
</dict>
</plist>
`;
}

function writeWorkflow(name, menuName, kind, command) {
  const dir = path.join(SERVICES_DIR, name, 'Contents');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'Info.plist'), infoPlist(menuName, kind));
  fs.writeFileSync(path.join(dir, 'document.wflow'), documentWflow(command, kind));
}

function install({ inboxDir, bundleId }) {
  try {
    const d = shQuote(inboxDir);
    const wake = `open -g -b ${shQuote(bundleId)} >/dev/null 2>&1 || true`;
    const filesCmd = [
      `d=${d}; mkdir -p "$d"`,
      'f="$d/$(date +%s)-$$-$RANDOM.files"',
      'for p in "$@"; do printf "%s\\n" "$p"; done > "$f.tmp" && mv "$f.tmp" "$f"',
      wake,
    ].join('\n');
    const textCmd = [
      `d=${d}; mkdir -p "$d"`,
      'f="$d/$(date +%s)-$$-$RANDOM.txt"',
      'cat > "$f.tmp" && mv "$f.tmp" "$f"',
      wake,
    ].join('\n');
    writeWorkflow(FILES_NAME, 'LuluPaste 바구니에 담기', 'files', filesCmd);
    writeWorkflow(TEXT_NAME, 'LuluPaste 바구니에 담기', 'text', textCmd);
    execFile('/System/Library/CoreServices/pbs', ['-update'], () => {});
    return {
      ok: true,
      message:
        '넣었어요. Finder에서는 오른쪽 클릭 → 빠른 동작, 글은 선택 후 오른쪽 클릭 → 서비스에 있어요. 바로 안 보이면 Finder를 다시 열어 주세요.',
    };
  } catch (e) {
    return { ok: false, message: '넣지 못했어요: ' + e.message };
  }
}

function uninstall() {
  for (const n of [FILES_NAME, TEXT_NAME]) {
    try {
      fs.rmSync(path.join(SERVICES_DIR, n), { recursive: true, force: true });
    } catch {}
  }
  execFile('/System/Library/CoreServices/pbs', ['-update'], () => {});
  return { ok: true, message: '오른쪽 클릭 메뉴에서 뺐어요.' };
}

module.exports = { install, uninstall, infoPlist, documentWflow };
