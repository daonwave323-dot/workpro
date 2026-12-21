# 다온 아케이드 (daon-arcade)

원강 님의 브라우저 게임 포털 첫 판. 정적 HTML/CSS/JS — 빌드 도구 없음, GitHub Pages 그대로 서빙.
배포 주소(첫 배포, workpro 저장소 하위): https://daonwave323-dot.github.io/workpro/daon-arcade/
정식 저장소 `daon-arcade`가 생기면 같은 파일을 루트로 옮기면 https://daonwave323-dot.github.io/daon-arcade/ 가 된다 (상대 경로만 써서 수정 불필요).

게임 파일은 이 저장소에 올리지 않는다. 카드·상세의 "지금 플레이 / 게임 시작"은 각 게임의 **원본 주소로 링크 아웃**하고
`?utm_source=daon-arcade&utm_medium=referral`을 붙여 어디서 들어왔는지 남긴다 (vibegamer.io와 같은 리퍼럴 방식).

## 파일

| 파일 | 내용 |
|---|---|
| `index.html` | 헤더(로고·메뉴·검색·언어 14개·콘텐츠 표시 수준·로그인) / 대문 뷰(히어로·필터 줄·카드 그리드·실시간 차트 띠·소개) / 상세 뷰 그릇 / 푸터 / TODO 주석 |
| `style.css` | 플랫 단색 스타일 (그라데이션·글로우·그림자 없음, 다크 배경 + 포인트 색 `#ff5a1f` 하나) |
| `app.js` | `games.json` 읽기, 검색·장르/도구 필터·카드·상세 뷰 전환(해시 `#game=<id>`), 스크린샷 갤러리, 공유·복사, 공유 링크 |
| `games.json` | 사이트 정보, 장르 목록, 제작 도구, 빈 자리 수, 게임 목록 |
| `assets/shots/` | 카드 썸네일 + 상세 스크린샷 (640×400 JPG, 실제 게임 화면 캡처에서 잘라 만든 것) |

## 화면 구조

- **대문** (`#`): 히어로 → 필터 줄(장르 · 제작 도구 · 무료 3D 에셋/GitHub 링크) → "게임 둘러보기" 카드 그리드(4열, 폰 2열) → 실시간 플레이 차트 띠(집계 준비 중) → 소개.
- **게임 상세** (`#game=<id>`, 같은 페이지 안에서 뷰 전환): 제목 · 제작자 링크 → 스크린샷 갤러리(‹ ›, 아래 썸네일) → 한 줄 설명 · 조회/플레이 수 · [▶ 게임 시작 ↗] · [공유] · 플레이 URL(복사) · 지원 기기 · 출시일 · 태그 칩 · 댓글 0개 → "이런 게임은 어때요"(등록된 실제 게임끼리만, 1개 이하면 숨김) → "게임 소개" 긴 글 → "이 게임을 만드셨나요? 내 게임으로 등록" → 댓글 자리("아직 댓글이 없어요") .
- 댓글·조회·플레이 수는 서버가 없어 **가짜 숫자를 넣지 않는다**. `views`/`plays`는 `0`으로 두고 집계 기능이 붙기 전까지 0으로 표시된다.
- 공유: `navigator.share`가 있으면 공유 시트, 없거나 실패하면 `clipboard.writeText`로 링크 복사 + 토스트.
- 해시 경로: `#game=<id>` 상세, `#games` 목록, `#new` 신작순, `#about`, `#chart`.

## 게임 카드 추가하는 법

1. **스크린샷**: 16:10 비율(640×400) JPG를 `assets/shots/<id>-1.jpg`, `<id>-2.jpg` … 로 넣는다. 첫 장이 카드 썸네일.
2. **`games.json`의 `games` 배열에 항목 하나 추가**:

```json
{
  "id": "my-game",
  "title": "게임 제목",
  "desc": "한 줄 설명 (카드에는 두 줄, 상세 패널에는 전체).",
  "tags": ["전략", "아케이드"],
  "creator": "원강 님",
  "creatorHandle": "@wongang3",
  "tool": "Pickle AI",
  "status": "playable",
  "date": "2026-12-25",
  "devices": "모바일 · 데스크톱",
  "thumb": "assets/shots/my-game-1.jpg",
  "shots": ["assets/shots/my-game-1.jpg", "assets/shots/my-game-2.jpg"],
  "preview": null,
  "url": "https://원본-게임-주소/?utm_source=daon-arcade&utm_medium=referral",
  "sourceUrl": "https://원본-게임-주소/",
  "source": "work/작업폴더/",
  "intro": ["게임 소개 첫 문단", "조작법·규칙 문단"],
  "views": 0,
  "plays": 0
}
```

- `status`: `"playable"`이면 [▶ 게임 시작 ↗]이 원본으로 링크 아웃된다. `"soon"`이면 "준비 중" 카드가 되고 `url`은 `null`, `note` 한 줄로 이유를 적는다.
- `preview`: 비워 두는 영상 자리. 나중에 미리보기 영상 경로(예: `assets/clips/my-game-8s.mp4`)를 넣으면 카드에 마우스를 올릴 때만 재생되고, 상세 갤러리 첫 장이 영상(길이 배지 `0:35` 식)으로 바뀐다.
- 새 장르를 쓰려면 맨 위 `tags` 배열에도 추가한다. `moreGenres`는 "모두 보기"로 펼쳐지는 추가 장르 목록.
- 빈 자리 수는 `placeholderCount`(지금 19) — 실제 게임이 늘면 줄이거나 `0`으로 둔다.

## 배포

- 지금(2026-12-22): `daonwave323-dot/workpro` 저장소의 `daon-arcade/` 폴더 → https://daonwave323-dot.github.io/workpro/daon-arcade/
  (Pickle GitHub 연결에 저장소 생성 권한이 없어 새 저장소 `daon-arcade`를 못 만들어, 데모 허브인 workpro에 올림)
- 정식 저장소 `daon-arcade`가 생기면 이 폴더 내용을 그 저장소 `main` 루트에 그대로 푸시하고 Pages를 켜면 https://daonwave323-dot.github.io/daon-arcade/ 로 동작한다.
