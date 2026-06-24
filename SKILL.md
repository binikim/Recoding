---
name: recoding-app-development
description: |
  Recoding 음성 녹음기 앱 개발 지침.
  Electron 기반 Mac/Windows 크로스플랫폼 음성 녹음기.
  녹음, 파형 시각화, MP3/WAV 저장, 배포 빌드를 포함한 전체 개발 워크플로우.
---

# 🎙️ Recoding 앱 개발 지침

## 프로젝트 개요

| 항목 | 내용 |
|------|------|
| 앱 이름 | Recoding |
| 타입 | Electron 데스크탑 앱 |
| 플랫폼 | macOS + Windows |
| 언어 | JavaScript (Node.js + 브라우저) |
| 빌드 도구 | electron-builder 25 |
| 위치 | `/Users/bini/Desktop/Recoding/` |

---

## 환경 설정

### Node.js 경로 (시스템에 PATH 미등록)
```bash
# 항상 이 prefix 사용
PATH="/Users/bini/nodejs/bin:$PATH" npm <명령어>
```

### 개발 실행
```bash
PATH="/Users/bini/nodejs/bin:$PATH" npm start
```

---

## 파일 구조 & 역할

### `main.js` — Electron 메인 프로세스
- BrowserWindow 생성 (680×820, titleBarStyle: hiddenInset)
- **마이크 권한**: `systemPreferences.askForMediaAccess('microphone')` 호출 필수
- `setPermissionRequestHandler` + `setPermissionCheckHandler` 모두 설정
- `NSMicrophoneUsageDescription` → package.json의 `extendInfo`에 명시

### `app.js` — 렌더러 로직
- **상태 머신**: `'idle' | 'recording' | 'stopped'`
- **녹음**: `MediaRecorder API` (webm/opus 포맷)
- **비주얼라이저**: `AnalyserNode` → canvas에 바 그래프
- **캔버스 초기화**: `window.load` 이후에 `resizeCanvas()` 호출 (DOM 렌더 전 호출 시 width=0 버그)
- **MP3 변환**: lamejs CDN (`https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js`)
- **WAV 변환**: 순수 JS PCM 인코딩 (외부 라이브러리 불필요)

### `style.css` — 디자인 시스템
- CSS 변수 기반 (`--accent-purple`, `--gradient-main` 등)
- 라이트 테마 (배경: `#f0f2f8`)
- 저장 형식 모달: `.format-modal-overlay` → 바텀 시트 애니메이션

### `index.html` — UI 구조
- 헤더: 로고 "Recoding" + 마이크 상태 배지
- 녹음 섹션: 비주얼라이저 캔버스 + 타이머 + 컨트롤 버튼 + 볼륨 미터
- 녹음 목록: 빈 상태 / 아이템 (재생·다운로드·삭제)
- 저장 형식 모달: MP3 / WAV 선택
- Toast 알림

---

## 빌드 명령어

```bash
# Mac DMG 빌드 (배포용)
PATH="/Users/bini/nodejs/bin:$PATH" npm run dist:mac
# 출력: dist/Recoding-1.0.x.dmg

# Windows EXE 빌드 (Windows 머신에서 실행 권장)
PATH="/Users/bini/nodejs/bin:$PATH" npm run dist:win
# 출력: dist/Recoding Setup 1.0.x.exe

# 동시 빌드
PATH="/Users/bini/nodejs/bin:$PATH" npm run dist:all
```

> ⚠️ **Windows 크로스빌드 주의**: Mac에서 Windows NSIS 빌드 시 Wine 필요.  
> Wine 없이 빌드하려면 package.json의 `win.target`을 `"portable"`로 변경.

---

## macOS 마이크 권한 (중요)

패키징된 앱에서 마이크가 안 될 때 체크 목록:

1. **`main.js`**: `systemPreferences.askForMediaAccess('microphone')` 호출 확인
2. **`main.js`**: `setPermissionCheckHandler`에서 `'media'` 반환 확인
3. **`package.json`**: `mac.extendInfo.NSMicrophoneUsageDescription` 설정 확인
4. **`entitlements.plist`**: `com.apple.security.device.audio-input: true` 확인
5. **macOS 설정**: 시스템 설정 → 개인 정보 및 보안 → 마이크 → Recoding 허용

---

## GitHub 업로드 방법

```bash
# 1. git 초기화 (처음 한 번만)
cd /Users/bini/Desktop/Recoding
git init
git add .
git commit -m "feat: initial commit — Recoding v1.0.1"

# 2. GitHub에서 저장소 생성
# https://github.com/new → 저장소명: Recoding → Create repository

# 3. 원격 연결 & 푸시
git remote add origin https://github.com/<깃헙아이디>/Recoding.git
git branch -M main
git push -u origin main

# 4. 이후 수정 후 업데이트
git add .
git commit -m "fix: 수정 내용 요약"
git push
```

---

## 자주 하는 수정

### 타이틀 변경
- 앱 타이틀바: `main.js` → `title: '녹음기'`
- 앱 탭 제목: `index.html` → `<title>레코딩 — 음성 녹음기</title>`
- 로고 텍스트: `index.html` → `<span class="logo-text">Recoding</span>`

### 저장 형식 추가
- `app.js`의 `convertToMp3()` / `convertToWav()` 함수 참고
- 새 형식 추가 시 `openFormatModal()` → 버튼 → 변환함수 순으로 추가

### 비주얼라이저 스타일 변경
- `app.js`의 `drawBars()` 함수: 바 개수(`barCount`), 색상(gradient) 수정
- `app.js`의 `drawIdle()` 함수: 대기 중 애니메이션 수정

### 버전 올리기
- `package.json`의 `"version"` 수정
- `git tag v1.0.2 && git push --tags`

---

## 알려진 이슈 & 해결법

| 증상 | 원인 | 해결 |
|------|------|------|
| 설치 후 녹음 안 됨 | 마이크 권한 미허용 | 시스템 설정 → 마이크 → Recoding 허용 |
| 비주얼라이저 안 보임 | 캔버스 크기 0 | `window.load` 후 `resizeCanvas()` 호출 |
| "개발자 확인 불가" | 코드서명 없음 | 우클릭 → 열기 또는 `xattr -cr` |
| MP3 변환 실패 | lamejs CDN 로드 실패 | 인터넷 연결 확인, 또는 WAV 사용 |
| DMG만 없고 blockmap만 있음 | DMG 삭제됨 | `npm run dist:mac` 재빌드 |
