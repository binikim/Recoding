# 🎙️ Recoding — 음성 녹음기

심플하고 아름다운 Mac & Windows용 음성 녹음기 (Electron 기반)

![버전](https://img.shields.io/badge/version-1.0.1-blueviolet)
![플랫폼](https://img.shields.io/badge/platform-macOS%20%7C%20Windows-lightgrey)
![라이선스](https://img.shields.io/badge/license-MIT-green)

---

## ✨ 기능

- 🎙️ 마이크 음성 녹음
- 📊 실시간 오디오 파형 비주얼라이저
- ⏱️ 정밀 타이머 (centisecond)
- 🔊 볼륨 미터
- 📋 녹음 목록 관리 (재생 / 삭제)
- 💾 MP3 / WAV 형식 선택 저장
- 🍎 macOS 네이티브 타이틀바 & 트래픽 라이트 버튼

---

## 🚀 설치 & 실행

### 개발 환경 실행
```bash
# 의존성 설치
npm install

# 앱 실행
npm start
```

### 배포 빌드
```bash
# Mac DMG 빌드
npm run dist:mac

# Windows EXE 빌드 (Windows에서 실행)
npm run dist:win

# Mac + Windows 동시 빌드
npm run dist:all
```

---

## 🗂️ 프로젝트 구조

```
Recoding/
├── main.js          # Electron 메인 프로세스 (윈도우 생성, 마이크 권한)
├── preload.js       # Electron 보안 브릿지
├── index.html       # UI 구조
├── style.css        # 디자인 시스템 & 스타일
├── app.js           # 녹음 로직, 비주얼라이저, MP3/WAV 변환
├── assets/
│   ├── icon.icns    # macOS 아이콘
│   ├── icon.ico     # Windows 아이콘
│   └── icon.png     # 원본 아이콘
├── entitlements.plist       # macOS 권한 설정
├── package.json     # 프로젝트 설정 & 빌드 설정
└── .gitignore
```

---

## 🛠️ 기술 스택

| 항목 | 기술 |
|------|------|
| 프레임워크 | Electron 33 |
| UI | HTML5 + Vanilla CSS + JS |
| 음성 녹음 | MediaRecorder API |
| 오디오 분석 | Web Audio API (AnalyserNode) |
| MP3 변환 | lamejs |
| WAV 변환 | 순수 JS (PCM 인코딩) |
| 빌드 | electron-builder 25 |

---

## 📌 빌드 시 참고사항

- **Mac → Windows 크로스빌드**: Windows 머신에서 `npm run dist:win` 권장
- **마이크 권한**: macOS는 처음 실행 시 권한 팝업 → "허용" 필요
- **Gatekeeper 우회**: 서명 없는 앱은 우클릭 → 열기

---

## 📄 라이선스

MIT © 2025 Recoding
