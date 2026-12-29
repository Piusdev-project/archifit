// What the README files and the archifit.io plugin page both say. A test keeps the README files the same.

import type { Localized } from './i18n/localized';

export const REQUESTS: readonly Localized[] = [
  { en: 'Draw the architecture of this repository', ko: '이 저장소의 구조를 그려 줘' },
  {
    en: 'Draw a sequence diagram of the login flow',
    ko: '로그인 흐름을 시퀀스 다이어그램으로 그려 줘',
  },
  { en: 'Draw an ERD of this schema', ko: '이 스키마를 ERD로 그려 줘' },
];

export const PRIVACY: readonly Localized[] = [
  {
    en: 'The diagram travels in the part of the link after #, which browsers do not send to the server.',
    ko: '그림은 링크의 # 뒤에 들어 있고, 브라우저는 이 부분을 서버로 보내지 않습니다.',
  },
  {
    en: 'Anyone who has the file or the link can read the whole diagram. Leave out passwords, keys, and internal addresses.',
    ko: '파일이나 링크를 받은 사람은 그림 전체를 볼 수 있습니다. 비밀번호, 키, 내부 주소는 넣지 마세요.',
  },
  {
    en: 'The plugin and the npm package collect no usage data.',
    ko: '플러그인과 npm 패키지는 사용 기록을 모으지 않습니다.',
  },
  {
    en: 'At most once a day, drawing a diagram reads the latest version number from GitHub. It is an ordinary web request and carries nothing from the diagram. Set ARCHIFIT_NO_UPDATE_CHECK=1 to turn it off.',
    ko: '그림을 그릴 때 하루에 한 번까지 GitHub에서 최신 버전 번호를 읽습니다. 일반적인 웹 요청이고 그림 내용은 보내지 않습니다. 끄려면 ARCHIFIT_NO_UPDATE_CHECK=1을 설정하세요.',
  },
];
