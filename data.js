// 오타 몬스터 우리말 학습만화 (100컷) 통합 데이터
// 11개 에피소드, 100개 컷(구글 드라이브 원본 ID 유지), 맞춤법 핵심 비법, 정화 퀴즈

const DRIVE_ROOT_FOLDER_URL = "https://drive.google.com/drive/folders/1jkDVg5VGt96BULblJZ85_a4Z_ma_8-WD";

const EPISODES = [
  {
    id: 1,
    label: "1화",
    topic: "낫다 vs 낳다",
    shortTopic: "낫다 / 낳다",
    start: 1,
    end: 8,
    folderId: "1POWqvkta5JuE119aEFPLLT_ryol2Ey8c",
    monster: "알 낳는 슬라임",
    tipCut: 5,
    summary: "병이 좋아지거나 더 좋을 때는 ‘낫다’, 아기·알·결과를 세상에 내놓을 때는 ‘낳다’를 써요.",
    ruleBadge: "좋아지면 ㅅ(낫다) · 아기/알은 ㅎ(낳다)",
    comparisons: [
      { word: "낫다", meaning: "병이나 상처가 좋아지다 / 둘 중 더 좋다", good: "감기가 어서 낫기를 바라!", bad: "감기가 어서 낳기를 바라!" },
      { word: "낳다", meaning: "아기나 알을 낳다 / 어떤 결과를 이루다", good: "닭이 알을 세 개 낳았다.", bad: "닭이 알을 세 개 나았다." }
    ],
    quizzes: [
      {
        q: "할머니, 감기 어서 (    )!",
        choices: ["나으세요", "낳으세요"],
        answer: 0,
        explain: "병이 좋아진다는 뜻이므로 ‘낫다’의 활용형인 ‘나으세요’가 맞아요."
      },
      {
        q: "엄마 고양이가 귀여운 새끼를 네 마리 (    ).",
        choices: ["나았다", "낳았다"],
        answer: 1,
        explain: "새끼나 알을 세상에 내놓을 때는 ㅎ 받침인 ‘낳다(낳았다)’를 써요."
      },
      {
        q: "어제보다 오늘 날씨가 훨씬 (    ).",
        choices: ["낫다", "낳다"],
        answer: 0,
        explain: "비교해서 ‘더 좋다’는 뜻일 때는 ‘낫다’를 써요."
      }
    ]
  },
  {
    id: 2,
    label: "2화",
    topic: "금세 vs 금새",
    shortTopic: "금세 / 금새",
    start: 9,
    end: 16,
    folderId: "1TDSs1-Rmmp5SArsSGavZfsM8wpeGhMry",
    monster: "황금새 몬스터",
    tipCut: 12,
    summary: "‘지금 바로(금시에)’의 줄임말은 ‘금세’예요. ‘금새’는 물건 값의 비싸고 싼 정도를 뜻해요.",
    ruleBadge: "금시에 → 금세 (시간) · 물건값 → 금새",
    comparisons: [
      { word: "금세", meaning: "‘금시에’의 줄임말, 아주 짧은 시간 안에 바로", good: "숙제를 금세 다 끝냈다.", bad: "숙제를 금새 다 끝냈다." },
      { word: "금새", meaning: "물건의 값, 시세의 비싸고 싼 정도", good: "요즘 딸기 금새가 많이 올랐다.", bad: "요즘 딸기 금세가 많이 올랐다." }
    ],
    quizzes: [
      {
        q: "아이스크림이 더워서 (    ) 녹아 버렸어.",
        choices: ["금세", "금새"],
        answer: 0,
        explain: "‘금시에(아주 빨리)’의 줄임말이므로 ‘금세’가 맞아요."
      },
      {
        q: "방금 구름이 끼더니 (    ) 비가 내리기 시작했다.",
        choices: ["금새", "금세"],
        answer: 1,
        explain: "짧은 시간 안에 곧바로 일어날 때는 ‘금세’를 써요."
      },
      {
        q: "‘금세’는 원래 어떤 말의 줄임말일까요?",
        choices: ["금시에", "금사이에"],
        answer: 0,
        explain: "‘금시에’가 줄어들어 ‘금세’가 되었어요!"
      }
    ]
  },
  {
    id: 3,
    label: "3화",
    topic: "어의없다 vs 어이없다",
    shortTopic: "어의없다 / 어이없다",
    start: 17,
    end: 24,
    folderId: "1vRCN_dm6YYYuWs-jJYjULo9EP2yz64MM",
    monster: "조선 시대 어의",
    tipCut: 19,
    summary: "기가 막히고 황당할 때는 ‘어이없다’예요! ‘어이’는 맷돌 손잡이, ‘어의’는 임금님의 의사를 뜻해요.",
    ruleBadge: "맷돌 손잡이 = 어이없다 · 임금님 의사 = 어의",
    comparisons: [
      { word: "어이없다", meaning: "일이 너무 뜻밖이어서 기가 막히다", good: "너무 어이없는 실수를 했다.", bad: "너무 어의없는 실수를 했다." },
      { word: "어의(御醫)", meaning: "임금이나 왕족의 병을 고치던 의사", good: "임금님을 진맥하는 어의가 들어왔다.", bad: "임금님을 진맥하는 어이가 들어왔다." }
    ],
    quizzes: [
      {
        q: "우산을 챙겼는데 비가 그쳐서 정말 (    ).",
        choices: ["어의없다", "어이없다"],
        answer: 1,
        explain: "황당하고 기가 막힐 때는 ‘어이없다’가 맞아요. ‘어의’는 임금님 의사예요."
      },
      {
        q: "‘어이없다’의 ‘어이’는 옛날 물건 중 무엇을 가리키나요?",
        choices: ["맷돌 손잡이", "임금님 가마"],
        answer: 0,
        explain: "맷돌을 돌리려는데 손잡이(어이)가 없으면 황당한 데서 유래했어요."
      },
      {
        q: "다음 중 맞춤법이 올바른 문장은?",
        choices: ["어이없어서 웃음이 나왔다.", "어의없어서 웃음이 나왔다."],
        answer: 0,
        explain: "‘어이없다’가 바른 표기예요."
      }
    ]
  },
  {
    id: 4,
    label: "4화",
    topic: "띄어쓰기 (아버지가 방에)",
    shortTopic: "띄어쓰기",
    start: 25,
    end: 32,
    folderId: "11NTvt1jGSZuJ-CpgWF9zIikaLTOgiDmD",
    monster: "거대 가방 몬스터",
    tipCut: 27,
    summary: "띄어쓰기 한 칸에 문장의 뜻이 완전히 달라져요! 단어(명사·동사 등)마다 띄고, 조사(가·에·을)는 앞말에 붙여요.",
    ruleBadge: "조사는 앞말에 찰싹 · 새 단어는 한 칸 띄기",
    comparisons: [
      { word: "아버지가 방에", meaning: "‘아버지가(주어)’ + ‘방에(장소)’ 들어가신다", good: "아버지가 방에 들어가신다.", bad: "아버지 가방에 들어가신다." },
      { word: "나 물 좀 줘", meaning: "‘나(사람)’에게 ‘물(마실 것)’을 달라는 뜻", good: "목말라, 나 물 좀 줘!", bad: "목말라, 나물 좀 줘!" }
    ],
    quizzes: [
      {
        q: "아빠가 방 안으로 들어가시는 상황의 바른 띄어쓰기는?",
        choices: ["아버지가 방에 들어가신다.", "아버지 가방에 들어가신다."],
        answer: 0,
        explain: "조사 ‘가’는 ‘아버지’에 붙이고, 새 단어 ‘방에’ 앞에서 띄어 써요."
      },
      {
        q: "목이 말라서 마실 물을 부탁할 때 바른 표현은?",
        choices: ["나물 좀 주세요.", "나 물 좀 주세요."],
        answer: 1,
        explain: "‘나’와 ‘물’을 붙여 쓰면 반찬 ‘나물’이 되어 뜻이 완전히 달라져요!"
      },
      {
        q: "‘엄마가죽을끓인다’를 올바르게 띄어 쓴 것은?",
        choices: ["엄마 가죽을 끓인다.", "엄마가 죽을 끓인다."],
        answer: 1,
        explain: "조사 ‘가’를 ‘엄마’에 붙이고 ‘죽을’과 띄어 써야 오해가 없어요."
      }
    ]
  },
  {
    id: 5,
    label: "5화",
    topic: "어떻게 vs 어떡해",
    shortTopic: "어떻게 / 어떡해",
    start: 33,
    end: 40,
    folderId: "1PGJjrms8-2PoyM0jeGXqfMoOcEqPEijd",
    monster: "눈물바다 몬스터",
    tipCut: 36,
    summary: "뒤에 꾸미는 말이 오고 방법을 물을 땐 ‘어떻게’, ‘어떻게 해’의 줄임말로 문장을 끝맺을 땐 ‘어떡해’예요.",
    ruleBadge: "방법·꾸밈 = 어떻게 · ‘어떻게 해’ 줄임 = 어떡해",
    comparisons: [
      { word: "어떻게", meaning: "어떤 방법으로, 어떤 상태로 (뒤에 동사·형용사가 옴)", good: "이 문제 어떻게 풀어?", bad: "이 문제 어떡해 풀어?" },
      { word: "어떡해", meaning: "‘어떻게 해’의 줄임말 (그 자체로 문장 끝맺음 가능)", good: "지갑을 잃어버렸어, 어떡해!", bad: "지갑을 잃어버렸어, 어떻게!" }
    ],
    quizzes: [
      {
        q: "준비물을 집에 두고 왔어. 이제 (    )!",
        choices: ["어떻게", "어떡해"],
        answer: 1,
        explain: "‘어떻게 해’를 줄여 문장을 끝낼 때는 ‘어떡해’가 맞아요."
      },
      {
        q: "이 종이비행기는 (    ) 접으면 멀리 날아가?",
        choices: ["어떻게", "어떡해"],
        answer: 0,
        explain: "뒤의 ‘접으면’을 꾸미며 방법을 물을 때는 ‘어떻게’를 써요."
      },
      {
        q: "‘어떡해’를 원래 말로 풀어 쓰면 무엇일까요?",
        choices: ["어떻게 해", "어떠한 게"],
        answer: 0,
        explain: "‘어떻게 해’가 줄어서 ‘어떡해’가 되었어요."
      }
    ]
  },
  {
    id: 6,
    label: "6화",
    topic: "웬일 vs 왠일",
    shortTopic: "웬일 / 왠지",
    start: 41,
    end: 50,
    folderId: "1aPzVFV09_6yz-nfqftKk4gYP9MK4dJih",
    monster: "수수께끼 몬스터",
    tipCut: 45,
    summary: "‘왜인지’가 줄어든 ‘왠지’ 딱 하나만 ‘왠(ㅙ)’을 쓰고, ‘웬일·웬걸·웬만큼’ 등 나머지는 모두 ‘웬(ㅞ)’을 써요!",
    ruleBadge: "‘왠지(=왜인지)’만 ㅙ · 나머지는 전부 ‘웬’!",
    comparisons: [
      { word: "웬", meaning: "‘어찌 된’, ‘어떠한’의 뜻 (웬일, 웬걸, 웬만하면)", good: "네가 일찍 일어나다니 웬일이야?", bad: "네가 일찍 일어나다니 왠일이야?" },
      { word: "왠지", meaning: "‘왜인지’의 줄임말 (이유를 모르게)", good: "오늘은 왠지 좋은 일이 생길 것 같아.", bad: "오늘은 웬지 좋은 일이 생길 것 같아." }
    ],
    quizzes: [
      {
        q: "비도 안 오는데 우산을 쓰다니 (    )이야?",
        choices: ["웬일", "왠일"],
        answer: 0,
        explain: "‘어찌 된 일’이라는 뜻이므로 ‘웬일’이 맞아요. ‘왠일’은 없는 말이에요!"
      },
      {
        q: "오늘은 (    ) 기분이 아주 상쾌해.",
        choices: ["웬지", "왠지"],
        answer: 1,
        explain: "‘왜인지’의 줄임말인 ‘왠지’만 ‘ㅙ’를 써요."
      },
      {
        q: "(    )하면 오늘 안에 숙제를 끝내자.",
        choices: ["웬만", "왠만"],
        answer: 0,
        explain: "‘왠지’를 뺀 나머지는 모두 ‘웬’! 따라서 ‘웬만하면’이 맞아요."
      }
    ]
  },
  {
    id: 7,
    label: "7화",
    topic: "되다 vs 돼다",
    shortTopic: "되 / 돼",
    start: 51,
    end: 60,
    folderId: "13t1aISA6lLdzYpdKTwPEiKbiXj2dRm97",
    monster: "‘됬’ 혼란 몬스터",
    tipCut: 55,
    summary: "‘되/돼’ 자리에 ‘하/해’를 넣어 보세요! ‘하’가 어울리면 ‘되’, ‘해’가 어울리면 ‘돼’예요. 그리고 ‘됬’은 세상에 없는 글자예요!",
    ruleBadge: "하 = 되 · 해 = 돼 · ‘됬’은 무조건 ‘됐’!",
    comparisons: [
      { word: "되 (← 하)", meaning: "‘하’를 넣었을 때 자연스러운 자리 (되고, 되니, 안 되겠다)", good: "청소가 다 되면 알려 줘. (하면 ✓)", bad: "청소가 다 돼면 알려 줘." },
      { word: "돼 (← 해)", meaning: "‘되어’의 줄임말, ‘해’가 자연스러운 자리 (안 돼, 됐어)", good: "여기에 들어가면 안 돼! (안 해 ✓)", bad: "여기에 들어가면 안 되! / 다 됬어!" }
    ],
    quizzes: [
      {
        q: "선생님, 교실 청소 다 (    )!",
        choices: ["됬어요", "됐어요"],
        answer: 1,
        explain: "‘되어 + ㅆ어요 → 됐어요’! ‘됬’이라는 글자는 한글 맞춤법에 없어요."
      },
      {
        q: "복도에서 뛰면 절대 안 (    )!",
        choices: ["되", "돼"],
        answer: 1,
        explain: "‘안 해’로 바꾸어 자연스러우므로 ‘안 돼’가 맞아요."
      },
      {
        q: "내일 소풍 날에는 비가 안 오면 좋겠는데, 잘 (    )?",
        choices: ["될까", "됄까"],
        answer: 0,
        explain: "‘할까’가 자연스러우므로 ‘될까’가 맞아요."
      }
    ]
  },
  {
    id: 8,
    label: "8화",
    topic: "며칠 vs 몇일",
    shortTopic: "며칠",
    start: 61,
    end: 70,
    folderId: "1EzZJWlg5hEmiKlhjvGhBp72GmgM-4OfP",
    monster: "달력 몬스터",
    tipCut: 64,
    summary: "달력의 날짜를 물을 때도, 기간을 말할 때도 예외 없이 **무조건 ‘며칠’**만 맞아요! ‘몇일’은 언제나 틀린 표기예요.",
    ruleBadge: "날짜도 기간도 예외 없이 무조건 ‘며칠’!",
    comparisons: [
      { word: "며칠 (날짜)", meaning: "그달의 몇 번째 날인지 물을 때", good: "오늘이 몇 월 며칠이야?", bad: "오늘이 몇 월 몇일이야?" },
      { word: "며칠 (기간)", meaning: "그리 많지 않은 얼마 동안의 날", good: "며칠 뒤에 현장 체험 학습을 가요.", bad: "몇일 뒤에 현장 체험 학습을 가요." }
    ],
    quizzes: [
      {
        q: "우리 반 소풍이 몇 월 (    )이었지?",
        choices: ["며칠", "몇일"],
        answer: 0,
        explain: "날짜를 물을 때도 ‘몇일’이 아니라 무조건 ‘며칠’이에요!"
      },
      {
        q: "(    ) 전부터 열심히 준비한 발표회 날이다.",
        choices: ["몇일", "며칠"],
        answer: 1,
        explain: "기간을 나타낼 때도 ‘며칠’만 표준어예요."
      },
      {
        q: "‘며칠’과 ‘몇일’에 대한 설명으로 맞는 것은?",
        choices: ["‘며칠’만 바른 표기이고 ‘몇일’은 쓰지 않는다.", "날짜는 ‘몇일’, 기간은 ‘며칠’로 나누어 쓴다."],
        answer: 0,
        explain: "발음과 표준어 규정에 따라 모든 경우에 ‘며칠’ 하나로만 적어요."
      }
    ]
  },
  {
    id: 9,
    label: "9화",
    topic: "부치다 vs 붙이다",
    shortTopic: "부치다 / 붙이다",
    start: 71,
    end: 80,
    folderId: "1e9y6Q_AIkcyAzZCyDwg-yYMBKkKSbI2u",
    monster: "풀딱지 몬스터",
    tipCut: 75,
    summary: "풀·테이프처럼 떨어지지 않게 찰싹 달라붙게 하면 ‘붙이다’, 편지 발송·부채질·전 굽기 등은 ‘부치다’를 써요.",
    ruleBadge: "찰싹 달라붙으면 ‘붙이다’ · 보내고/굽고/부채질은 ‘부치다’",
    comparisons: [
      { word: "붙이다", meaning: "맞닿아 떨어지지 않게 하다 (스티커, 풀, 우표, 불, 별명)", good: "봉투에 우표를 붙이고 벽에 포스터를 붙였다.", bad: "봉투에 우표를 부쳤다." },
      { word: "부치다", meaning: "편지·짐을 보내다 / 부채질하다 / 전을 굽다 / 회의에 넘기다", good: "우체통에 편지를 부치고 김치전을 부쳤다.", bad: "우체통에 편지를 붙이고 김치전을 붙였다." }
    ],
    quizzes: [
      {
        q: "할머니께 드릴 편지를 우체통에 (    ).",
        choices: ["부쳤다", "붙였다"],
        answer: 0,
        explain: "편지나 소포를 보내는 것은 ‘부치다(부쳤다)’예요."
      },
      {
        q: "편지 봉투 오른쪽 위에 우표를 반듯하게 (    ).",
        choices: ["부쳤다", "붙였다"],
        answer: 1,
        explain: "우표를 봉투에 찰싹 달라붙게 하는 것이므로 ‘붙이다(붙였다)’가 맞아요."
      },
      {
        q: "비 오는 날에는 역시 바삭한 김치전을 (    ) 먹어야 제맛이지!",
        choices: ["부쳐", "붙여"],
        answer: 0,
        explain: "프라이팬에 전·빈대떡을 익힐 때는 ‘부치다(부쳐)’를 써요."
      }
    ]
  },
  {
    id: 10,
    label: "10화",
    topic: "안 vs 않",
    shortTopic: "안 / 않",
    start: 81,
    end: 90,
    folderId: "1saVLDhlsKBn8_nU32ad7pvw25zEUre9T",
    monster: "청개구리 몬스터",
    tipCut: 85,
    summary: "‘안’은 ‘아니’의 줄임말이라 문장에서 빼도 말이 되고, ‘않’은 ‘아니하’의 줄임말이라 뒤의 어미와 함께 써요.",
    ruleBadge: "‘안’ = 빼도 문장 OK (안 먹어) · ‘않’ = 아니하 (먹지 않아)",
    comparisons: [
      { word: "안 (← 아니)", meaning: "용언 앞에서 부정. ‘안’을 빼고 읽어도 문장이 성립해요!", good: "오늘은 비가 안 온다. (온다 ✓)", bad: "오늘은 비가 않 온다." },
      { word: "않 (← 아니하)", meaning: "‘-지 않다’ 꼴로 뒤에 붙는 부정. ‘아니하’로 바꿀 수 있어요!", good: "숙제를 미루지 않는다. (아니한다 ✓)", bad: "숙제를 미루지 안는다." }
    ],
    quizzes: [
      {
        q: "어제 일찍 잤더니 오늘은 졸리지 (    )!",
        choices: ["안아", "않아"],
        answer: 1,
        explain: "‘졸리지 아니해’의 줄임말이므로 ‘않아’가 맞아요."
      },
      {
        q: "동생이 채소를 잘 (    ) 먹어서 걱정이야.",
        choices: ["안", "않"],
        answer: 0,
        explain: "‘안’을 빼도 ‘잘 먹어서’로 말이 되므로 ‘안’이 맞아요."
      },
      {
        q: "약속을 꼭 지킬게, 절대 잊지 (    )!",
        choices: ["안을게", "않을게"],
        answer: 1,
        explain: "‘잊지 아니할게’가 줄어든 표현이므로 ‘않을게’가 맞아요."
      }
    ]
  },
  {
    id: 11,
    label: "11화",
    topic: "다르다 vs 틀리다",
    shortTopic: "다르다 / 틀리다",
    start: 91,
    end: 100,
    folderId: "10udMdQRoOsKR_N0SY1WPvWbEqNZBxQiw",
    monster: "빨간 X 도장 몬스터",
    tipCut: 94,
    summary: "정답이나 사실에 어긋날 때만 ‘틀리다(X)’를 쓰고, 서로 같지 않은 취향·생각·모양은 ‘다르다(≠)’를 써요!",
    ruleBadge: "같지 않음(≠) = 다르다 · 오답(✕) = 틀리다",
    comparisons: [
      { word: "다르다 (≠)", meaning: "비교하는 두 대상이 서로 같지 않다 (생각, 취향, 색깔)", good: "나와 친구는 좋아하는 음식이 달라요.", bad: "나와 친구는 좋아하는 음식이 틀려요." },
      { word: "틀리다 (✕)", meaning: "셈이나 사실·정답이 바르지 않고 어긋나다", good: "받아쓰기 문제 하나를 틀렸다.", bad: "받아쓰기 문제 하나를 달랐다." }
    ],
    quizzes: [
      {
        q: "쌍둥이라도 성격은 서로 조금씩 (    ).",
        choices: ["다르다", "틀리다"],
        answer: 0,
        explain: "성격에 맞고 틀림은 없고 서로 같지 않은 것이므로 ‘다르다’가 맞아요."
      },
      {
        q: "수학 시험에서 계산 실수로 한 문제를 (    ).",
        choices: ["달랐다", "틀렸다"],
        answer: 1,
        explain: "정답에서 어긋난 오답을 말할 때는 ‘틀리다(틀렸다)’를 써요."
      },
      {
        q: "“내 생각은 네 생각과 (    ).” 빈칸에 알맞은 말은?",
        choices: ["달라", "틀려"],
        answer: 0,
        explain: "생각이 서로 같지 않음을 존중할 때는 ‘다르다(달라)’를 써야 해요!"
      }
    ]
  }
];

const CUTS = [
  // 1화: 낫다 vs 낳다 (1~8)
  { num: 1, ep: 1, id: "1xes8Sm6_FPugPh0bm-alukrYXMPF1USt", file: "001컷_낫다vs낳다_편지쓰기.jpg", title: "편지 쓰기" },
  { num: 2, ep: 1, id: "1NzzM4TOuTgte4tygYXXSkkZD1Qc-yh9C", file: "002컷_낫다vs낳다_슬라임등장.jpg", title: "슬라임 등장" },
  { num: 3, ep: 1, id: "1G1F_acI8mF66zA6lBnpZFZtrEA-nzWfx", file: "003컷_낫다vs낳다_알세개.jpg", title: "알 세 개" },
  { num: 4, ep: 1, id: "1A3CMqvVU1mcxQjvgE9Ktnq0JJfBCX0G-", file: "004컷_낫다vs낳다_말끄미등장.jpg", title: "말끄미 등장" },
  { num: 5, ep: 1, id: "1zw5GTP2qrlxCiyJ--tuMnKfCs2m4R83D", file: "005컷_낫다vs낳다_마법연필.jpg", title: "마법 연필" },
  { num: 6, ep: 1, id: "1XuSNAtJNs6dzycABC18T0HbFfVy1ySvd", file: "006컷_낫다vs낳다_정화빔.jpg", title: "정화 빔" },
  { num: 7, ep: 1, id: "1X-Myw9wNiTvdoETfZ8R6G4IqsaesRzLN", file: "007컷_낫다vs낳다_금새실수.jpg", title: "‘금새’ 실수" },
  { num: 8, ep: 1, id: "13GPkozQddH2dl3GirX87eAsKh06vopQu", file: "008컷_낫다vs낳다_황금새등장예고.jpg", title: "황금새 등장 예고" },

  // 2화: 금세 vs 금새 (9~16)
  { num: 9, ep: 2, id: "1YVxFj295J4ogFc-9Q5hMvidU9qYiAMyp", file: "009컷_금세vs금새_황금새등장_수정본.jpg", title: "황금새 등장" },
  { num: 10, ep: 2, id: "15x0lA1P61TNGDc0t8-seTWTjNpwLNnr_", file: "010컷_금세vs금새_분필50만원_수정본.jpg", title: "분필 50만 원" },
  { num: 11, ep: 2, id: "1anWb0HRBh06k00RzgMGFy4abVeHqqbY7", file: "011컷_금세vs금새_분신술_수정본.jpg", title: "분신술" },
  { num: 12, ep: 2, id: "1IHn7qdyrvApAjP2TDKkbMQ2zxRtfVo1s", file: "012컷_금세vs금새_금시에비법_수정본.jpg", title: "‘금시에’ 비법" },
  { num: 13, ep: 2, id: "1Do_tCEruBuVYc7eHAH7lZod3qu-bwiZP", file: "013컷_금세vs금새_뜻비교_수정본.jpg", title: "뜻 비교" },
  { num: 14, ep: 2, id: "1QlJKgVV01ItW5tCksQpb4dLjvctADXqy", file: "014컷_금세vs금새_정화빔_수정본.jpg", title: "정화 빔" },
  { num: 15, ep: 2, id: "1ULZ9X0uDp6LmIN0Bacz_awuKC5K8xaLX", file: "015컷_금세vs금새_정화성공_수정본.jpg", title: "정화 성공" },
  { num: 16, ep: 2, id: "1za5xL3hhcTt5QUShualpdGv6Pu7NULJV", file: "016컷_금세vs금새_마무리예고_수정본.jpg", title: "마무리 및 3화 예고" },

  // 3화: 어의없다 vs 어이없다 (17~24)
  { num: 17, ep: 3, id: "1rdBZQUibHqUOVEzIE79oAJrnesiAGv2G", file: "017컷_어의없다vs어이없다_어의등장_수정본.jpg", title: "어의 등장" },
  { num: 18, ep: 3, id: "10C29pPyKzQ9w-Mza9FDqQNO7uUY_aB3Y", file: "018컷_어의없다vs어이없다_진맥소동.jpg", title: "진맥 소동" },
  { num: 19, ep: 3, id: "1a99glGjojVA3Dkchgn2lDym8fseT5qcX", file: "019컷_어의없다vs어이없다_맷돌손잡이.jpg", title: "맷돌 손잡이" },
  { num: 20, ep: 3, id: "1-Ra7baZS98zpeofVii-5uyD-kQnPWelS", file: "020컷_어의없다vs어이없다_정화빔.jpg", title: "정화 빔" },
  { num: 21, ep: 3, id: "130BprpJ-ZrrNC5tT_8_N17G00dLuAMyT", file: "021컷_어의없다vs어이없다_인삼사탕선물.jpg", title: "인삼 사탕 선물" },
  { num: 22, ep: 3, id: "1MzXPP0r8Y-aI0xRW1XrqMf81Ng2IT3yt", file: "022컷_어의없다vs어이없다_단톡방알림.jpg", title: "단톡방 알림" },
  { num: 23, ep: 3, id: "1oIDnuQbqnTZCvJnppXev9fed-vQjHOku", file: "023컷_어의없다vs어이없다_거대가방출현.jpg", title: "거대 가방 출현" },
  { num: 24, ep: 3, id: "1vtqZ5kxigkHc9jFjODkYL3b8offdxodV", file: "024컷_어의없다vs어이없다_아빠납치예고.jpg", title: "아빠 납치 예고" },

  // 4화: 띄어쓰기 (25~32)
  { num: 25, ep: 4, id: "1PBwYGxRzRJ52IsqEz-asqlEtlkJGZcQP", file: "025컷_띄어쓰기_가방추격전.jpg", title: "가방 추격전" },
  { num: 26, ep: 4, id: "1NPONIzPX1beEtlBSS06Ss8X3LyrhewdL", file: "026컷_띄어쓰기_아빠가방속.jpg", title: "아빠가 가방 속에?" },
  { num: 27, ep: 4, id: "1odQTwIUY09d2q2F8Nk4hbgVTTBFiE-LH", file: "027컷_띄어쓰기_한칸의마법.jpg", title: "한 칸의 마법" },
  { num: 28, ep: 4, id: "19nQpV6ifcn4cjpkgJTBaxATnEFCrQOqS", file: "028컷_띄어쓰기_정화빔.jpg", title: "정화 빔" },
  { num: 29, ep: 4, id: "1hZTNOKSP9OD-mZBUlD0p8CV0HPnFJ3By", file: "029컷_띄어쓰기_아빠무사귀환.jpg", title: "아빠 무사 귀환" },
  { num: 30, ep: 4, id: "1BSIQH96tFCZX7FGP0BEI00eez7lPGyL4", file: "030컷_띄어쓰기_나물좀줘소동.jpg", title: "‘나물 좀 줘’ 소동" },
  { num: 31, ep: 4, id: "1Y6Lgjpx5RVdteYqMssHvpK5e7pnN44Tm", file: "031컷_띄어쓰기_나물정리마법.jpg", title: "나물 정리 마법" },
  { num: 32, ep: 4, id: "1da_UGl5yItDx_ul0iGxuCFQpeHJNgr1M", file: "032컷_띄어쓰기_마무리및5화예고.jpg", title: "마무리 및 5화 예고" },

  // 5화: 어떻게 vs 어떡해 (33~40)
  { num: 33, ep: 5, id: "1U1VwKOJCLuGhpsF0SQkfzz_lJI-WeE4G", file: "033컷_어떻게vs어떡해_숙제고민.jpg", title: "숙제 고민" },
  { num: 34, ep: 5, id: "1MWMq3omqGv4Q4TqwkPzrvENzEQ7GVJ-p", file: "034컷_어떻게vs어떡해_눈물몬스터등장.jpg", title: "눈물 몬스터 등장" },
  { num: 35, ep: 5, id: "1B-j5nagNrjV12MsH6wbqF7xtg6CNpZVy", file: "035컷_어떻게vs어떡해_교실물바다.jpg", title: "교실 물바다" },
  { num: 36, ep: 5, id: "13eUZUkjhjIEXtnRu1B4pYdb3Vk40LQyD", file: "036컷_어떻게vs어떡해_칠판핵심비법.jpg", title: "칠판 핵심 비법" },
  { num: 37, ep: 5, id: "1O1SVoUdGLZTZhEKaIVOjYyB8OLo6wfKs", file: "037컷_어떻게vs어떡해_정화준비.jpg", title: "정화 준비" },
  { num: 38, ep: 5, id: "1xF8_6f1HBY5hYh-gQph8v_s0ON0Lv6BY", file: "038컷_어떻게vs어떡해_정화빔.jpg", title: "정화 빔" },
  { num: 39, ep: 5, id: "1kX70Cik1Z2jTGZi7f4wH8NnKQU6OW8qI", file: "039컷_어떻게vs어떡해_정화성공.jpg", title: "정화 성공" },
  { num: 40, ep: 5, id: "1QYi_OZVncLG1c2tkTO9IuyhuAEq8I9v9", file: "040컷_어떻게vs어떡해_마무리및6화예고.jpg", title: "마무리 및 6화 예고" },

  // 6화: 웬일 vs 왠일 (41~50)
  { num: 41, ep: 6, id: "12XAshVr9gzLQXQhXlu-aFoJYtPmKThFD", file: "041컷_웬일vs왠일_등굣길수수께끼.jpg", title: "등굣길 수수께끼" },
  { num: 42, ep: 6, id: "1vJItYtiXjRieYOJcWbTSMgxhWMvVuf_z", file: "042컷_웬일vs왠일_공책오타발생.jpg", title: "공책 오타 발생" },
  { num: 43, ep: 6, id: "1q8fnQUW2ghWMgTr4GifmfxNlOX-nV3-R", file: "043컷_웬일vs왠일_수수께끼몬스터등장.jpg", title: "수수께끼 몬스터 등장" },
  { num: 44, ep: 6, id: "1AMoRAotqP8zgQxFQJsJEKq7m8QNo2onK", file: "044컷_웬일vs왠일_덩굴물음표공격.jpg", title: "덩굴 물음표 공격" },
  { num: 45, ep: 6, id: "1UL66pD6hcf46flT2YCiT95txdqzWik-k", file: "045컷_웬일vs왠일_칠판핵심비법.jpg", title: "칠판 핵심 비법" },
  { num: 46, ep: 6, id: "1phUdfW0ZIVROv2M3jgjOfI3qJnKGS0mg", file: "046컷_웬일vs왠일_원리이해완료.jpg", title: "원리 이해 완료" },
  { num: 47, ep: 6, id: "17Mx90_f0BFmU4m6JuoDGfCI4dbaDx3Ot", file: "047컷_웬일vs왠일_정화개시준비.jpg", title: "정화 개시 준비" },
  { num: 48, ep: 6, id: "1xxMpIvgjTDaXvAD3xz3R3ZCeA14lM5yg", file: "048컷_웬일vs왠일_정화빔.jpg", title: "정화 빔" },
  { num: 49, ep: 6, id: "1JaxDwfCfu1QQ_0Q6UP3YGQ5YuUpCRr4C", file: "049컷_웬일vs왠일_정화성공.jpg", title: "정화 성공" },
  { num: 50, ep: 6, id: "1cbD1JhslixriU6Rpwy-c2tI8-OhHzRa4", file: "050컷_웬일vs왠일_마무리및7화예고.jpg", title: "마무리 및 7화 예고" },

  // 7화: 되다 vs 돼다 (51~60)
  { num: 51, ep: 7, id: "1U1OIwr7Zj0OMwwf8qdlmBK9HebkJG5la", file: "051컷_되다vs돼다_청소다됬어요도입.jpg", title: "‘청소 다 됬어요’ 도입" },
  { num: 52, ep: 7, id: "1inxo7nwEkoK32B3sNwT4nWC3SLG40bKH", file: "052컷_되다vs돼다_됬글자몬스터탄생.jpg", title: "‘됬’ 글자 몬스터 탄생" },
  { num: 53, ep: 7, id: "1-2RWXCSLQFcXL6YyWhsCXzlA0ZAr7vv3", file: "053컷_되다vs돼다_혼란몬스터등장.jpg", title: "혼란 몬스터 등장" },
  { num: 54, ep: 7, id: "11hbC7_DhKG5rzKhLd66RAXADxZcudO6F", file: "054컷_되다vs돼다_안돼안되공격.jpg", title: "‘안 돼/안 되’ 공격" },
  { num: 55, ep: 7, id: "16Bq7L2D0X4YedhDESAeMcdE9QIxMJOh0", file: "055컷_되다vs돼다_하해1초구별비법.jpg", title: "‘하/해’ 1초 구별 비법" },
  { num: 56, ep: 7, id: "1DVSK8QBTUK0imnljFmW8jQCAEYhg4ibc", file: "056컷_되다vs돼다_비법적용완료.jpg", title: "비법 적용 완료" },
  { num: 57, ep: 7, id: "1wBW7_pP41Ovmb8KTEFZEsGLW3C6aoZcf", file: "057컷_되다vs돼다_정화준비완료.jpg", title: "정화 준비 완료" },
  { num: 58, ep: 7, id: "1oh4QTZZITad2FpuJCy97olrYTWHJMU4Z", file: "058컷_되다vs돼다_정화빔.jpg", title: "정화 빔" },
  { num: 59, ep: 7, id: "1uendEARK9rW0zepJYuEvTZbCnC0PcPP6", file: "059컷_되다vs돼다_정화성공.jpg", title: "정화 성공" },
  { num: 60, ep: 7, id: "1tVlXgFTChDuCFCmDzJETPHGoUPtlR7vj", file: "060컷_되다vs돼다_마무리및8화예고.jpg", title: "마무리 및 8화 예고" },

  // 8화: 며칠 vs 몇일 (61~70)
  { num: 61, ep: 8, id: "1xRXjIzgNeB2vsDBXlTW-MqDLvp6dSmB6", file: "061컷_며칠vs몇일_소풍날짜도입.jpg", title: "소풍 날짜 도입" },
  { num: 62, ep: 8, id: "1o1dM4yZ0urONhEFnRHAW_LGyIRnru0Ap", file: "062컷_며칠vs몇일_달력몬스터등장.jpg", title: "달력 몬스터 등장" },
  { num: 63, ep: 8, id: "1iKdAe4oKd3pPp6BMoZDifGNurVSYpsGy", file: "063컷_며칠vs몇일_엉뚱날짜공격.jpg", title: "엉뚱 날짜 공격" },
  { num: 64, ep: 8, id: "1KY-LwWoLVto09HdeiB-e78BiWEYKr_hB", file: "064컷_며칠vs몇일_무조건며칠비법.jpg", title: "‘무조건 며칠’ 비법" },
  { num: 65, ep: 8, id: "1IZsoLucKW_KFvn3xp_ELXjaTRhAaNP27", file: "065컷_며칠vs몇일_정화개시.jpg", title: "정화 개시" },
  { num: 66, ep: 8, id: "1ocfe1Q20CDOBt9VPXfV982cjxEz7zyrk", file: "066컷_며칠vs몇일_정화빔.jpg", title: "정화 빔" },
  { num: 67, ep: 8, id: "1AQlvycDAQzQjioX0dJyK3UFTVFnJc867", file: "067컷_며칠vs몇일_정화성공.jpg", title: "정화 성공" },
  { num: 68, ep: 8, id: "1K7uJVpuvUerc9Z55w6gv3jiPVFTVoclw", file: "068컷_며칠vs몇일_소풍날짜확인.jpg", title: "소풍 날짜 확인" },
  { num: 69, ep: 8, id: "1G1mYW3fI7RJcEl2ItgHsfROFLBHtvSsw", file: "069컷_며칠vs몇일_편지붙이기실수.jpg", title: "‘편지 붙이기’ 실수" },
  { num: 70, ep: 8, id: "1ez0NCRSqfuH_USZHfkqvbv4Wwd4IlAEH", file: "070컷_며칠vs몇일_정리및9화예고.jpg", title: "정리 및 9화 예고" },

  // 9화: 부치다 vs 붙이다 (71~80)
  { num: 71, ep: 9, id: "1CR4T0fxfcYSZy2jOe32FiuonGqiAkCps", file: "071컷_부치다vs붙이다_풀딱지몬스터등장.jpg", title: "풀딱지 몬스터 등장" },
  { num: 72, ep: 9, id: "1ssv2Glwdzl5urNelvs0PI1a8mUtVnGGy", file: "072컷_부치다vs붙이다_벽에찰싹소동.jpg", title: "벽에 찰싹 소동" },
  { num: 73, ep: 9, id: "1Kn06cdbWEXnqooBbHaGK6A0VIykAJiJs", file: "073컷_부치다vs붙이다_부채칠판찰싹.jpg", title: "부채·칠판 찰싹" },
  { num: 74, ep: 9, id: "1ooL7XFF07irP2g7b__mVeqxjhnAiJLcp", file: "074컷_부치다vs붙이다_김치전소동.jpg", title: "김치전 소동" },
  { num: 75, ep: 9, id: "1o353UNGZXHY_NxiwjeBH-NlOVh1uljDB", file: "075컷_부치다vs붙이다_핵심비법설명.jpg", title: "핵심 비법 설명" },
  { num: 76, ep: 9, id: "15oFT6oYoM0BpuslehTf1iidDy8LP44Nf", file: "076컷_부치다vs붙이다_마법연필정화빔.jpg", title: "마법 연필 정화 빔" },
  { num: 77, ep: 9, id: "14FqrGuE6aTN398N5gUO8SJUZa5sJ9L2n", file: "077컷_부치다vs붙이다_정화성공.jpg", title: "정화 성공" },
  { num: 78, ep: 9, id: "1dPf40WhvAnscgiJn58K0chdeHPQ5U8Fo", file: "078컷_부치다vs붙이다_칠판복습정리.jpg", title: "칠판 복습 정리" },
  { num: 79, ep: 9, id: "1PkpsNEqF0myx92jMPo7fBl1ykWxfWdlw", file: "079컷_부치다vs붙이다_우체통편지부치기.jpg", title: "우체통 편지 부치기" },
  { num: 80, ep: 9, id: "1ILyMjnqyYuFrHj9tXBREETyNFHC_oUGn", file: "080컷_부치다vs붙이다_마무리및10화예고.jpg", title: "마무리 및 10화 예고" },

  // 10화: 안 vs 않 (81~90)
  { num: 81, ep: 10, id: "1Jcpe8Wia_Yzs_6PDASk1m-HHKP62VjLj", file: "081컷_안vs않_일기오타사건.jpg", title: "일기 오타 사건" },
  { num: 82, ep: 10, id: "1_PLH5G2Yomvum98FfhS_1AXidc5vYJh3", file: "082컷_안vs않_청개구리몬스터등장.jpg", title: "청개구리 몬스터 등장" },
  { num: 83, ep: 10, id: "11A00cjFzQT6QsSHYyQxKjjFmrilxWPSt", file: "083컷_안vs않_교실거꾸로소동.jpg", title: "교실 거꾸로 소동" },
  { num: 84, ep: 10, id: "1ZFTM_EhKJAIwSuAOy6jKaJCj5FSFJrcW", file: "084컷_안vs않_홀로그램원리설명.jpg", title: "홀로그램 원리 설명" },
  { num: 85, ep: 10, id: "1CbUvJ1CLe46ahKJsAckGAuPicTN_TBCo", file: "085컷_안vs않_초간단비법.jpg", title: "초간단 비법" },
  { num: 86, ep: 10, id: "13-5ccMddF1hPKjc7ZuUllnuxBe_ndTYK", file: "086컷_안vs않_마법연필정화빔.jpg", title: "마법 연필 정화 빔" },
  { num: 87, ep: 10, id: "1saEIpcQZtz257rBwha5Q5DUHJsoHvFmD", file: "087컷_안vs않_정화성공.jpg", title: "정화 성공" },
  { num: 88, ep: 10, id: "1tc9AZgNcph7jtvqmUoiUaAkPM7AHEZQM", file: "088컷_안vs않_칠판복습정리.jpg", title: "칠판 복습 정리" },
  { num: 89, ep: 10, id: "1yRUYu9sHRVyHDYkM8g_4504MlO8zGGch", file: "089컷_안vs않_11화예고_틀리다실수.jpg", title: "11화 예고 · ‘틀리다’ 실수" },
  { num: 90, ep: 10, id: "1S06SZ1y5s0zU2Q4ZUIIzSMxMqamT85iA", file: "090컷_안vs않_마무리및11화예고.jpg", title: "마무리 및 11화 예고" },

  // 11화: 다르다 vs 틀리다 (91~100)
  { num: 91, ep: 11, id: "12u5CSzE9gRyq8WN-EGSzUOhYSA8853tJ", file: "091컷_다르다vs틀리다_도장몬스터등장.jpg", title: "도장 몬스터 등장" },
  { num: 92, ep: 11, id: "17EUCEmd4oQml-crw9SaztVI6pBfWfOZB", file: "092컷_다르다vs틀리다_빨간X난동.jpg", title: "빨간 X 난동" },
  { num: 93, ep: 11, id: "1kjMcdYod3Grfh2pMLGxsGQkAFChiB4I2", file: "093컷_다르다vs틀리다_오타파워거대화.jpg", title: "오타 파워 거대화" },
  { num: 94, ep: 11, id: "1536b1o_TVUmxHQ4IcNzcqvPCdS6_C-SK", file: "094컷_다르다vs틀리다_말끄미비법.jpg", title: "말끄미 비법" },
  { num: 95, ep: 11, id: "185eC5IUA3_D2-HH8wPaHWvTqR0ktgQsu", file: "095컷_다르다vs틀리다_홀로그램비교.jpg", title: "홀로그램 비교" },
  { num: 96, ep: 11, id: "1Rjld-4qFPyFwf_tvfyAWR_O8QdB7PYbX", file: "096컷_다르다vs틀리다_마법연필정화빔.jpg", title: "마법 연필 정화 빔" },
  { num: 97, ep: 11, id: "1qPx0GQFJ5U9xnd13T4zJOYwi321UbSDD", file: "097컷_다르다vs틀리다_정화성공.jpg", title: "정화 성공" },
  { num: 98, ep: 11, id: "1fbcl4S7tsJ0mpCgKM61JRQlHVDm1k6uW", file: "098컷_다르다vs틀리다_칠판복습정리.jpg", title: "칠판 복습 정리" },
  { num: 99, ep: 11, id: "1nbwio4ru85y7qax_ZU32aLVGtDhe4eFj", file: "099컷_완결_말끝수호대임명장.jpg", title: "말끝 수호대 임명장 (완결)" },
  { num: 100, ep: 11, id: "140l0M492oPkhh2CvvsWnFFa8ey_8oa-h", file: "100컷_완결_우리말지킴이대단원.jpg", title: "우리말 지킴이 대단원 (완결)" }
];

// 몬스터 도감 메타데이터 및 마법 연필 직접 입력 받아쓰기 문항 (11화 × 2문항 = 22문항)
const EPISODE_EXTRAS = {
  1: {
    monsterCut: 2,
    monsterDesc: "‘낫다’를 ‘낳다’로 잘못 쓰면 통통 튀는 알을 계속 낳아 교실을 어지럽히는 슬라임이에요.",
    dictations: [
      { before: "할머니, 감기 어서 ", wrong: "낳으세요", after: "!", answers: ["나으세요"], explain: "병이 좋아질 때는 ‘낫다’를 활용해 ‘나으세요’라고 써요." },
      { before: "어미 새가 둥지에 알을 세 개 ", wrong: "나았다", after: ".", answers: ["낳았다"], explain: "알이나 새끼를 낳을 때는 ㅎ 받침인 ‘낳았다’가 맞아요." }
    ]
  },
  2: {
    monsterCut: 9,
    monsterDesc: "‘금세’를 ‘금새’로 쓰면 분필까지 50만 원 가격표를 붙여 버리는 황금새 몬스터예요.",
    dictations: [
      { before: "숙제를 집중해서 했더니 ", wrong: "금새", after: " 다 끝났어!", answers: ["금세"], explain: "‘금시에’의 줄임말인 ‘금세’가 바른 표기예요." },
      { before: "아이스크림이 더워서 ", wrong: "금새", after: " 녹아 버렸다.", answers: ["금세"], explain: "짧은 시간 안에 바로 일어날 때는 ‘금세’를 써요." }
    ]
  },
  3: {
    monsterCut: 17,
    monsterDesc: "‘어이없다’를 ‘어의없다’로 쓰면 조선 시대 임금님 의사가 나타나 진맥 소동을 일으켜요.",
    dictations: [
      { before: "지우개를 필통에 두고 한참 찾아서 정말 ", wrong: "어의없다", after: ".", answers: ["어이없다"], explain: "황당하고 기막힐 때는 맷돌 손잡이(어이)에서 온 ‘어이없다’가 맞아요." },
      { before: "너무 ", wrong: "어의없는", after: " 실수에 웃음이 터졌다.", answers: ["어이없는"], explain: "‘어의’는 임금님 의사! 황당한 일에는 ‘어이없는’이라고 적어요." }
    ]
  },
  4: {
    monsterCut: 25,
    monsterDesc: "띄어쓰기 한 칸을 빼먹으면 아빠를 가방에 집어삼키고 나물 산을 만드는 거대 가방 몬스터예요.",
    dictations: [
      { before: "", wrong: "아버지 가방에", after: " 들어가신다.", answers: ["아버지가 방에"], explain: "조사 ‘가’는 ‘아버지’에 붙이고 새 단어 ‘방에’를 띄어 ‘아버지가 방에’로 써요." },
      { before: "목말라요, ", wrong: "나물 좀 줘", after: "!", answers: ["나 물 좀 줘", "나 물 좀 줘요"], explain: "마실 물을 부탁할 때는 ‘나’와 ‘물’을 띄어 ‘나 물 좀 줘’라고 적어요." }
    ]
  },
  5: {
    monsterCut: 34,
    monsterDesc: "‘어떻게’와 ‘어떡해’를 헷갈리면 교실을 눈물바다로 만들어 버리는 울보 몬스터예요.",
    dictations: [
      { before: "숙제 공책을 집에 두고 왔어, 이제 ", wrong: "어떻게", after: "!", answers: ["어떡해"], explain: "‘어떻게 해’의 줄임말로 문장을 끝맺을 때는 ‘어떡해’가 맞아요." },
      { before: "이 어려운 문제를 ", wrong: "어떡해", after: " 풀어야 할까?", answers: ["어떻게"], explain: "뒤의 ‘풀어야’를 꾸미며 방법을 물을 때는 ‘어떻게’를 써요." }
    ]
  },
  6: {
    monsterCut: 43,
    monsterDesc: "‘웬’과 ‘왠’을 헷갈리면 덩굴 물음표로 공책을 휘감아 버리는 수수께끼 몬스터예요.",
    dictations: [
      { before: "네가 이렇게 일찍 등교하다니 ", wrong: "왠일", after: "이야?", answers: ["웬일"], explain: "‘왠지’를 뺀 나머지는 모두 ‘웬’! 따라서 ‘웬일’이 맞아요." },
      { before: "오늘은 ", wrong: "웬지", after: " 기분이 아주 좋아.", answers: ["왠지"], explain: "‘왜인지’의 줄임말인 ‘왠지’만 ‘ㅙ’를 써요." }
    ]
  },
  7: {
    monsterCut: 52,
    monsterDesc: "세상에 없는 글자 ‘됬’에서 태어나 ‘안 되/안 돼’ 혼란 공격을 퍼붓는 몬스터예요.",
    dictations: [
      { before: "선생님, 교실 청소 다 ", wrong: "됬어요", after: "!", answers: ["됐어요"], explain: "‘되어+ㅆ어요 → 됐어요’! ‘됬’은 없는 글자예요." },
      { before: "복도에서 뛰면 절대 안 ", wrong: "되", after: "!", answers: ["돼"], explain: "‘안 해’를 넣어 자연스러우므로 ‘안 돼’가 맞아요." }
    ]
  },
  8: {
    monsterCut: 62,
    monsterDesc: "‘며칠’을 ‘몇일’로 적으면 소풍 날짜를 엉뚱하게 뒤섞어 버리는 달력 몬스터예요.",
    dictations: [
      { before: "우리 반 소풍이 몇 월 ", wrong: "몇일", after: "이었지?", answers: ["며칠"], explain: "날짜를 물을 때도 예외 없이 무조건 ‘며칠’이에요." },
      { before: "", wrong: "몇일", after: " 뒤에 재미있는 운동회가 열려요.", answers: ["며칠"], explain: "기간을 말할 때도 언제나 ‘며칠’만 바른 표기예요." }
    ]
  },
  9: {
    monsterCut: 71,
    monsterDesc: "‘부치다’와 ‘붙이다’를 헷갈리면 부채와 김치전까지 칠판에 찰싹 붙여 버리는 풀딱지 몬스터예요.",
    dictations: [
      { before: "할머니께 드릴 편지를 우체통에 ", wrong: "붙였다", after: ".", answers: ["부쳤다"], explain: "편지나 짐을 보낼 때는 ‘부치다(부쳤다)’를 써요." },
      { before: "봉투 오른쪽 위에 예쁜 우표를 ", wrong: "부쳤다", after: ".", answers: ["붙였다"], explain: "우표를 봉투에 달라붙게 하는 것은 ‘붙이다(붙였다)’예요." }
    ]
  },
  10: {
    monsterCut: 82,
    monsterDesc: "‘안’과 ‘않’을 틀리면 교실을 거꾸로 뒤집어 놓는 청개구리 몬스터예요.",
    dictations: [
      { before: "어제 일찍 잤더니 오늘은 졸리지 ", wrong: "안아", after: "!", answers: ["않아"], explain: "‘졸리지 아니해’의 줄임말이므로 ‘않아’가 맞아요." },
      { before: "오늘은 우산이 없는데 비가 ", wrong: "않", after: " 왔으면 좋겠어.", answers: ["안"], explain: "빼고 읽어도 말이 되는 짧은 부정은 ‘안’이에요." }
    ]
  },
  11: {
    monsterCut: 91,
    monsterDesc: "서로 다른 취향과 생각에 빨간 X 도장을 마구 찍어 대는 도장 몬스터예요.",
    dictations: [
      { before: "나와 친구는 좋아하는 색깔이 서로 ", wrong: "틀려요", after: ".", answers: ["달라요"], explain: "취향·생각이 같지 않을 때는 ‘다르다(달라요)’를 써요." },
      { before: "받아쓰기 시험에서 아쉽게 한 문제를 ", wrong: "달랐다", after: ".", answers: ["틀렸다"], explain: "정답에 어긋난 오답에는 ‘틀리다(틀렸다)’가 맞아요." }
    ]
  }
};

EPISODES.forEach(ep => {
  const extra = EPISODE_EXTRAS[ep.id];
  if (extra) {
    ep.monsterCut = extra.monsterCut;
    ep.monsterDesc = extra.monsterDesc;
    ep.dictations = extra.dictations;
  }
});

