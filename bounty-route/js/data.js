/* 현상금 항로 — 데이터 (오리지널 설정. 원작 고유명사·외형·대사·음악 없음) */
(function () {
  'use strict';
  var BR = (window.BR = window.BR || {});

  /* 시드 RNG (테스트 재현용) */
  BR.rng = function (seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------------- 함선과 지휘관 ---------------- */
  BR.SHIP_NAME = '흑연';
  BR.COMMANDER = {
    name: '한수',
    tag: '게으른 지휘관',
    motto: '싸움은 피한다. 다만 물러설 데가 없으면, 그때는 민다.'
  };

  /* ---------------- 크루 3인 ---------------- */
  BR.CREW_IDS = ['muk', 'eunja', 'bull'];
  BR.CREW = {
    muk: {
      id: 'muk', name: '묵', role: '기관장', initial: '묵', specialty: 'engine', hp: 30,
      passive: '땜질', trait: '말수 적다',
      desc: '있는 부위를 초당 2 수리 · 추진에 있으면 선체도 초당 0.7 회복',
      quotes: { repair: '…붙였다.', down: '…괜찮다.', win: '…끝.' }
    },
    eunja: {
      id: 'eunja', name: '은자', role: '조타수', initial: '은', specialty: 'helm', hp: 30,
      passive: '알뜰 조타', trait: '돈에 밝다',
      desc: '조타에 있으면 회피 +20%p · 회피 기동 연료 소모 0',
      quotes: { dodgeFree: '연료 0. 이득.', dodge: '연료 1. 싸다.', retreat: '안 싸우는 게 제일 싸다.', win: '수리비 빼고 남는다.' }
    },
    bull: {
      id: 'bull', name: '불똥', role: '포술수', initial: '불', specialty: 'weapon', hp: 30,
      passive: '겁 없는 연사', trait: '겁 없이 나선다',
      desc: '무기에 있으면 연사 +25% · 명중 +12%p',
      quotes: { fire: '하나 부쉈다.', charge: '그래, 박자.', down: '…한 번 더.', win: '시원하네.' }
    }
  };

  /* ---------------- 부위 ---------------- */
  BR.PART_ORDER = ['engine', 'helm', 'weapon', 'shield'];
  BR.PART_NAME = { engine: '추진', helm: '조타', weapon: '무기', shield: '방어' };
  BR.PART_TRAIT = {
    engine: '부수면 회피 기동 불가 · 적 추진이면 도주 불가',
    helm: '부수면 회피 0 · 적 조타면 적 명중·회피 급감',
    weapon: '부수면 무기·드론 정지',
    shield: '부수면 방어막 0 · 재생 정지'
  };

  /* ---------------- 무기 4종 ---------------- */
  BR.WEAPONS = [
    { id: 'auto', letter: 'A', name: '연사포', cd: 0.34, dmg: 2.6, acc: 0.80, kind: 'shell', speed: 540, target: 'weapon', desc: '근거리 연사 · 빠른 장전' },
    { id: 'missile', letter: 'B', name: '미사일', cd: 5.0, dmg: 16, acc: 0.95, kind: 'missile', speed: 250, target: 'shield', desc: '장전 김 · 부위 집중(부위 피해 ×1.15)' },
    { id: 'beam', letter: 'C', name: '광선', cd: 4.0, dmg: 12, acc: 1.0, kind: 'beam', speed: 0, target: 'shield', desc: '0.9초 집속 · 방어막 무시' },
    { id: 'drone', letter: 'D', name: '드론', cd: 0.70, dmg: 2.2, acc: 0.88, kind: 'bolt', speed: 420, target: 'weapon', desc: '자동 추격 · 수리 모드 전환' }
  ];
  BR.WEAPON_BY_ID = {};
  BR.WEAPONS.forEach(function (w) { BR.WEAPON_BY_ID[w.id] = w; });
  BR.WNAME = { auto: '연사포', missile: '미사일', beam: '광선', drone: '드론' };

  /* ---------------- 아군 기본값 ---------------- */
  BR.PLAYER_BASE = {
    hull: 100, shield: 20,
    parts: { engine: 40, helm: 40, weapon: 45, shield: 45 },
    fuel: 5, fuelMax: 5,
    shieldRegen: 2.4, shieldDelay: 1.3,
    baseEvade: 0.08,
    dodgeCd: 6.0, dodgeTime: 1.2, dodgeMiss: 0.72,
    focusWeaponSlow: 0.70, focusRegenMult: 2.0,
    skipFuel: 2, retreatFuel: 3, retreatTime: 2.4,
    chargeSpeed: 1.40, chargeDmg: 1.25, chargeEnemyAcc: 0.08
  };

  /* ---------------- 영구 개조 (부품으로 구매) ---------------- */
  BR.UPGRADES = [
    { id: 'hull', name: '장갑판', desc: '최대 선체 +14 (지금 선체도 +14)', max: 3, costs: [2, 4, 6] },
    { id: 'shield', name: '방어막 축전기', desc: '최대 방어막 +4', max: 3, costs: [2, 4, 6] },
    { id: 'fuel', name: '연료 탱크', desc: '최대·시작 연료 +1 (우회·도주·회피에 쓴다)', max: 2, costs: [2, 4] },
    { id: 'plating', name: '부위 장갑', desc: '모든 부위 HP +15%', max: 2, costs: [3, 5] },
    { id: 'auto', name: '연사포 강선', desc: '연사포 피해 +18%', max: 3, costs: [2, 4, 6] },
    { id: 'missile', name: '미사일 탄두', desc: '미사일 피해 +22%', max: 3, costs: [2, 4, 6] },
    { id: 'beam', name: '광선 집속기', desc: '광선 피해 +22%', max: 3, costs: [2, 4, 6] },
    { id: 'drone', name: '드론 회로', desc: '드론 피해·수리 +25%', max: 2, costs: [2, 4] },
    { id: 'aim', name: '조준 보정', desc: '명중 +6%p', max: 2, costs: [2, 4] },
    { id: 'repair', name: '응급 정비함', desc: '교전 승리 시 선체 회복 +10', max: 2, costs: [2, 4] }
  ];
  BR.UPGRADE_BY_ID = {};
  BR.UPGRADES.forEach(function (u) { BR.UPGRADE_BY_ID[u.id] = u; });

  /* ---------------- 적선 5종 ---------------- */
  BR.ENEMIES = {
    cutter: {
      id: 'cutter', name: '초계정', tag: '빠름 · 약함', diff: 1,
      hull: 104, shield: 0, shieldRegen: 0, evade: 0.20, scale: 0.84, style: 'cutter',
      parts: { order: ['weapon', 'shield', 'helm', 'engine'], hp: { engine: 28, helm: 23, weapon: 34, shield: 24 } },
      weapons: [{ part: 'weapon', id: 'gun', name: '연사포', dmg: 3.2, cd: 0.80, acc: 0.74, speed: 470, kind: 'shell' }],
      flee: { at: 0.30, time: 3.4 },
      bounty: 120, scrap: 2,
      desc: '얇은 장갑의 단속정. 추진을 부수면 도망가지 못한다.'
    },
    mining: {
      id: 'mining', name: '채굴선', tag: '느림 · 단단 · 드론', diff: 2,
      hull: 172, shield: 14, shieldRegen: 1.4, evade: 0.03, scale: 1.02, style: 'miner',
      parts: { order: ['weapon', 'shield', 'helm', 'engine'], hp: { engine: 62, helm: 48, weapon: 64, shield: 76 } },
      weapons: [
        { part: 'weapon', id: 'laser', name: '채굴 레이저', dmg: 6.2, cd: 1.5, acc: 0.80, speed: 520, kind: 'shell' },
        { part: 'weapon', id: 'mdrone', name: '채굴 드론', dmg: 3.0, cd: 0.70, acc: 0.84, speed: 360, kind: 'drone' }
      ],
      flee: { at: 0.12, time: 4.0 },
      bounty: 170, scrap: 3,
      desc: '두꺼운 선체에 드론을 붙여 따라다닌다. 느려서 맞히기 쉽다.'
    },
    frigate: {
      id: 'frigate', name: '호위함', tag: '방어막 · 미사일', diff: 2,
      hull: 190, shield: 36, shieldRegen: 3.0, evade: 0.09, scale: 0.95, style: 'frigate',
      parts: { order: ['weapon', 'shield', 'helm', 'engine'], hp: { engine: 64, helm: 60, weapon: 88, shield: 82 } },
      weapons: [
        { part: 'weapon', id: 'gun', name: '연사포', dmg: 2.9, cd: 0.72, acc: 0.76, speed: 470, kind: 'shell' },
        { part: 'weapon', id: 'msl', name: '미사일', dmg: 17, cd: 4.2, acc: 0.90, speed: 240, kind: 'missile' }
      ],
      flee: { at: 0.20, time: 4.0 },
      bounty: 220, scrap: 4,
      desc: '방어막 발생기를 꺾어야 피해가 선체까지 박힌다.'
    },
    flagship: {
      id: 'flagship', name: '해적 기함', tag: '다부위', diff: 3,
      hull: 290, shield: 30, shieldRegen: 2.6, evade: 0.07, scale: 1.12, style: 'flagship',
      parts: {
        order: ['gun', 'msl', 'shield', 'helm', 'engine'],
        hp: { engine: 66, helm: 72, gun: 100, msl: 78, shield: 104 },
        names: { gun: '주포', msl: '미사일' }, shorts: { gun: '주포', msl: '미사' }
      },
      weapons: [
        { part: 'gun', id: 'gun', name: '주포', dmg: 4.6, cd: 0.60, acc: 0.76, speed: 480, kind: 'shell' },
        { part: 'msl', id: 'msl', name: '미사일', dmg: 16, cd: 3.8, acc: 0.90, speed: 240, kind: 'missile' }
      ],
      flee: { at: 0.17, time: 4.2 },
      bounty: 300, scrap: 6,
      desc: '주포·미사일·방어가 따로 논다. 어느 부위부터 꺾을지가 승부처.'
    },
    boss: {
      id: 'boss', name: '보스 순양함', tag: '3페이즈 · 부위 6', diff: 4,
      hull: 860, shield: 42, shieldRegen: 2.4, evade: 0.06, scale: 1.35, style: 'boss',
      parts: {
        order: ['gunL', 'gunF', 'msl', 'shield', 'helm', 'engine'],
        hp: { gunL: 82, gunF: 94, msl: 78, shield: 102, helm: 82, engine: 90 },
        names: { gunL: '현측 포탑', gunF: '선수 주포', msl: '미사일 격납고', shield: '방어막 발생기', helm: '조타 함교', engine: '추진 기관' },
        shorts: { gunL: '현측포', gunF: '선수포', msl: '격납고', shield: '방어막', helm: '함교', engine: '추진' }
      },
      weapons: [
        { part: 'gunL', id: 'gunL', name: '현측 포탑', dmg: 3.2, cd: 0.58, acc: 0.78, speed: 480, kind: 'shell' },
        { part: 'gunF', id: 'gunF', name: '선수 주포', dmg: 9.5, cd: 2.3, acc: 0.82, speed: 420, kind: 'shell' },
        { part: 'msl', id: 'msl', name: '미사일', dmg: 16, cd: 3.8, acc: 0.90, speed: 240, kind: 'missile' }
      ],
      flee: null,
      bounty: 500, scrap: 10,
      phases: {
        p2: { at: 0.66, volley: { cd: 8.5, telegraph: 2.6, dmg: 22, speed: 300, name: '전열 소사' } },
        p3: { at: 0.33, dmgMult: 1.4, cdSpeed: 1.38, volleyCd: 7.0 }
      },
      desc: '3페이즈. 2페이즈부터 전열 소사가 날아오고, 3페이즈엔 장갑이 벗겨진다.'
    }
  };

  /* ---------------- 항로 (4 노드) ---------------- */
  BR.ROUTE = {
    name: '항로 ① 국경 너머 회수 구역',
    legs: [
      {
        title: '국경 초계',
        offers: [
          { enemy: 'cutter', label: '국경 순찰 초계정', note: '빠르지만 얇다' },
          { enemy: 'mining', label: '표류 채굴선', note: '단단하고 드론이 붙는다' }
        ]
      },
      {
        title: '소행성대',
        offers: [
          { enemy: 'mining', label: '밀수 채굴선', note: '한 번 더 — 부품이 두툼하다' },
          { enemy: 'frigate', label: '호위함', note: '방어막과 미사일' }
        ]
      },
      {
        title: '해적 구역',
        offers: [
          { enemy: 'frigate', label: '해적 호위함', note: '방어막과 미사일' },
          { enemy: 'flagship', label: '해적 기함', note: '다부위 — 어렵지만 부품 6' }
        ]
      },
      {
        title: '회수 대상',
        offers: [
          { enemy: 'boss', label: '보스 순양함', note: '3페이즈 · 부위 6 · 우회 불가' }
        ]
      }
    ]
  };

  /* ---------------- 지휘관·크루 대사 (짧고 건조하게) ---------------- */
  BR.LINES = {
    battleStart: ['돈 드는 싸움은 사양한다. 근데 피할 수 없으면 빨리 끝낸다.', '계산부터 하자.'],
    pause: ['잠깐. 계산한다.', '멈춰.'],
    resume: ['간다.'],
    dodge: ['흘린다.'],
    focus: ['버틴다.', '방어막에 모은다.'],
    unfocus: ['다시 푼다.'],
    enemyFlee: ['쫓을 이유는 없다. 절반만 받고 끝내자.'],
    enemyFleeBlocked: ['추진을 부쉈으니 못 도망간다.'],
    retreatStart: ['돈은 다음에. 돌아간다.'],
    retreatDone: ['손해 없다. 됐다.'],
    partBroken: ['…하나 잃었다. 계산이 어긋났다.'],
    crewDown: ['…내 배치 탓이지.'],
    desperateOn: ['물러설 데가 없네. 그럼 밀어붙인다.'],
    chargeOn: ['간다. 비켜.'],
    chargeOff: ['물러난다.'],
    volley: ['온다. 피하거나 버텨라.'],
    phase: ['패턴이 바뀐다.'],
    win: ['계산대로다.'],
    winBoss: ['…끝났다. 수금하자.'],
    lose: ['계산이 틀렸다. 다음엔 다르게.'],
    fled: ['도망갔다. 절반만 받는다.'],
    map: ['이길 만한 것만 고른다. 안 되면 우회한다.'],
    skip: ['싸우지 않는 것도 방법이다.'],
    refit: ['쓸 돈은 쓴다.'],
    broke: ['부품이 모자란다. 참는다.'],
    notDesperate: ['아직 물러설 데가 있다.'],
    crewHello: ['현상금 220. 수리비 빼고 남기자.']
  };

  BR.pickLine = function (key, rng) {
    var arr = BR.LINES[key];
    if (!arr || !arr.length) return '';
    var r = rng ? rng() : Math.random();
    return arr[Math.floor(r * arr.length) % arr.length];
  };
})();
