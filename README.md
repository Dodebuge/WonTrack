# MyTrack 설계 문서

개인 프로젝트를 YouTrack 처럼 관리하는 도구이자, 여러 언어를 쓰는 이직용 포트폴리오입니다.
화면은 TypeScript와 React, 핵심 API는 Kotlin과 Spring Boot, 알림은 Go, 통계는 Python으로 만들고 직접 서버에 배포합니다.

| 문서 | 내용 |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 시스템 구성, 서비스별 책임, 이벤트 규약, 기술 선택, 배포와 보안 |
| [DATA-MODEL.md](DATA-MODEL.md) | 서비스별 DB 스키마와 표, 값 규칙 |
| [API.md](API.md) | core-api 와 stats 의 엔드포인트, 빠른 추가 문법 |
| [UI.md](UI.md) | 화면 구조, 라우팅, 화면별 명세, 상호작용, 디자인 토큰 |
| [ROADMAP.md](ROADMAP.md) | 17주 개발 일정, 주차별 작업과 완료 기준 |

문서 안의 **[가정]** 표시는 아직 확인하지 않은 부분입니다. 개발하면서 바뀌면 문서를 먼저 고치고 코드를 고칩니다.

작성일 2026-12-09
