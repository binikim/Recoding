const { app, BrowserWindow, Menu, systemPreferences } = require('electron');
const path = require('path');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 680,
    height: 820,
    minWidth: 520,
    minHeight: 700,
    title: '녹음기',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 18 },
    backgroundColor: '#f0f2f8',
    vibrancy: 'sidebar',
    visualEffectState: 'active',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      allowRunningInsecureContent: false,
    },
    icon: path.join(__dirname, 'assets', 'icon.icns'),
  });

  // ── 마이크 권한 핸들러 (패키징된 앱에서 필수) ──────────────────────
  // 권한 요청: getUserMedia() 호출 시 macOS가 허용 여부 물어볼 때
  mainWindow.webContents.session.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      if (permission === 'media' || permission === 'microphone') {
        callback(true);
      } else {
        callback(false);
      }
    }
  );

  // 권한 체크: 이미 허용된 권한인지 확인할 때 (이게 없으면 getUserMedia가 바로 거부됨)
  mainWindow.webContents.session.setPermissionCheckHandler(
    (webContents, permission) => {
      if (permission === 'media' || permission === 'microphone') {
        return true;
      }
      return false;
    }
  );

  mainWindow.loadFile('index.html');

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createMenu() {
  const template = [
    {
      label: 'Recoding',
      submenu: [
        { label: 'Recoding 정보', role: 'about' },
        { type: 'separator' },
        { label: '서비스', role: 'services' },
        { type: 'separator' },
        { label: 'Recoding 숨기기', role: 'hide' },
        { label: '나머지 숨기기', role: 'hideOthers' },
        { label: '모두 보기', role: 'unhide' },
        { type: 'separator' },
        { label: 'Recoding 종료', role: 'quit', accelerator: 'Cmd+Q' },
      ],
    },
    {
      label: '편집',
      submenu: [
        { label: '실행 취소', role: 'undo', accelerator: 'Cmd+Z' },
        { label: '다시 실행', role: 'redo', accelerator: 'Shift+Cmd+Z' },
        { type: 'separator' },
        { label: '잘라내기', role: 'cut', accelerator: 'Cmd+X' },
        { label: '복사', role: 'copy', accelerator: 'Cmd+C' },
        { label: '붙여넣기', role: 'paste', accelerator: 'Cmd+V' },
        { label: '전체 선택', role: 'selectAll', accelerator: 'Cmd+A' },
      ],
    },
    {
      label: '보기',
      submenu: [
        { label: '새로고침', role: 'reload', accelerator: 'Cmd+R' },
        { type: 'separator' },
        { label: '전체 화면', role: 'togglefullscreen', accelerator: 'Ctrl+Cmd+F' },
        { type: 'separator' },
        { label: '개발자 도구', role: 'toggleDevTools', accelerator: 'Alt+Cmd+I' },
      ],
    },
    {
      label: '창',
      submenu: [
        { label: '최소화', role: 'minimize', accelerator: 'Cmd+M' },
        { label: '닫기', role: 'close', accelerator: 'Cmd+W' },
        { type: 'separator' },
        { label: '맨 앞으로 가져오기', role: 'front' },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// ── Electron 이벤트 ──────────────────────────────────────────────────
app.whenReady().then(async () => {
  // macOS 시스템 레벨 마이크 권한 요청 (패키징 앱 필수)
  if (process.platform === 'darwin') {
    try {
      const micAccess = await systemPreferences.askForMediaAccess('microphone');
      console.log('[Recoding] 마이크 권한:', micAccess ? '허용됨' : '거부됨');
    } catch (err) {
      console.error('[Recoding] 마이크 권한 요청 오류:', err);
    }
  }

  createWindow();
  createMenu();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
