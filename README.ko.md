# ArchiFit

Claude Code와 Codex가 그린 다이어그램을 캔버스에서 바로 고칩니다.

[English](README.md)

![ArchiFit으로 그린 고객 지원 에이전트](https://archifit.io/plugin/support-agent-ko-light.webp)

다이어그램을 그려 달라고 하면 HTML 파일을 받습니다.

- **보기**: 인터넷 없이 열리고 외부로 요청을 보내지 않습니다. 마우스를 올리면 연결이 강조되고, 부품을 누르면 설명이 나옵니다. 끌어서 여러 부품을 고르고 ⌘C(Ctrl+C)를 누르면 ArchiFit 캔버스에 붙여넣을 수 있게 복사되고, ⌘⇧C(Ctrl+Shift+C)를 누르면 PNG 이미지로 복사됩니다.
- **고치기**: 오른쪽 위 버튼을 누르면 같은 그림이 [archifit.io](https://archifit.io/ko)에서 열립니다. 부품을 옮기고 연결을 바꾼 뒤 다시 공유할 수 있습니다. 로그인은 필요 없습니다.

파일 없이 그림만 보내려면 에이전트에게 링크를 달라고 하세요. 그림 전체가 주소에 들어 있어서 깁니다.

부품과 연결마다 종류가 있어서 재시도, 도구 호출, 외래 키가 서로 다른 모양으로 그려집니다.

## 설치

Node.js 20.12 이상이 필요합니다.

**Claude Code**

```
/plugin marketplace add Piusdev-project/archifit
/plugin install archifit@piusdev
```

**Codex**

```
codex plugin marketplace add Piusdev-project/archifit
codex plugin add archifit@piusdev
```

## 업데이트

새 버전이 나오면 에이전트가 그림을 그린 뒤 알려 주고, 업데이트할지 묻습니다. 직접 하려면 다음을 실행하세요.

**Claude Code**

```
claude plugin marketplace update piusdev
claude plugin update archifit@piusdev
```

그다음 `/reload-plugins`를 실행합니다. 자동으로 업데이트하려면 `/plugin`의 **Marketplaces**에서 `piusdev`를 고르고 auto-update를 켜세요.

**Codex**

```
codex plugin marketplace upgrade piusdev
codex plugin add archifit@piusdev
```

## 사용

평소 말로 부탁하면 됩니다.

- "이 저장소의 구조를 그려 줘"
- "로그인 흐름을 시퀀스 다이어그램으로 그려 줘"
- "이 스키마를 ERD로 그려 줘"

파일은 프로젝트에 이미 그림을 모아 둔 폴더가 있으면 그곳에, 없으면 `diagrams/`에 저장됩니다. 다른 곳에 두려면 부탁할 때 말하거나 `CLAUDE.md` 또는 `AGENTS.md`에 폴더를 적으세요.

에이전트와 LangGraph 흐름, 계층형(layered) 백엔드, AWS·GCP·Azure·Cloudflare·Oracle Cloud 인프라, UML(class, sequence, state machine, activity, component, deployment), 순서도(flowchart), 계층 구조(layer stack), 트리와 조직도(tree), 이벤트 모델링(event modeling), 데이터 흐름도(data flow), ERD와 데이터베이스 스키마, C4 모델(C4 model)을 그립니다.

## 개인정보

- 그림은 링크의 `#` 뒤에 들어 있고, 브라우저는 이 부분을 서버로 보내지 않습니다.
- 파일이나 링크를 받은 사람은 그림 전체를 볼 수 있습니다. 비밀번호, 키, 내부 주소는 넣지 마세요.
- 플러그인과 npm 패키지는 사용 기록을 모으지 않습니다. archifit.io는 쿠키에 동의한 방문만 세고, 그림은 받지 않습니다.
- 그림을 그릴 때 하루에 한 번까지 GitHub에서 최신 버전 번호를 읽습니다. 일반적인 웹 요청이고 그림 내용은 보내지 않습니다. 끄려면 `ARCHIFIT_NO_UPDATE_CHECK=1`을 설정하세요.

## 생성기 직접 실행

```
node plugins/archifit/skills/archifit/scripts/archifit.mjs parts
node plugins/archifit/skills/archifit/scripts/archifit.mjs draw input.json -o diagram.html --lang ko
```

입력 형식은 [SKILL.md](plugins/archifit/skills/archifit/SKILL.md)에 있습니다.

## 개발

```
cd packages/archifit
pnpm install
pnpm build
pnpm test
```

`pnpm build`는 `plugins/archifit/skills/archifit/scripts/archifit.mjs`를 다시 만듭니다. 바뀐 파일을 함께 커밋하세요.

npm 패키지에는 import 용 진입점도 있습니다. archifit.io 가 쓰는 것이라 버전이 오르면 바뀔 수 있습니다.

## 참고한 프로젝트

그림을 읽는 방식은 [archify](https://github.com/tt-a1i/archify)와 [diagram-design](https://github.com/cathrynlavery/diagram-design)을 참고했습니다. [React Flow](https://reactflow.dev), [ELK](https://github.com/kieler/elkjs), [Lucide](https://lucide.dev)로 만들었습니다. 라이선스는 [THIRD_PARTY_NOTICES.md](plugins/archifit/skills/archifit/scripts/THIRD_PARTY_NOTICES.md)에 있습니다.

## 라이선스

[MIT](LICENSE). [vendor-icons](packages/archifit/vendor-icons)의 AWS, Azure, Google Cloud 아이콘은 각 회사 소유이며 MIT 라이선스가 적용되지 않습니다. 사용 조건은 [NOTICE.md](packages/archifit/vendor-icons/NOTICE.md)에 있습니다.
