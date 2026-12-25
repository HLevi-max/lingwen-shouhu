const STATUS_LABELS = {
  basic: '展品外观',
  partial: '细节观察',
  placeholder: '展品观察',
  'design-note': '设计边界说明',
};

/**
 * 2D 展品介绍的数据。
 * 01、07、08 款都是展品本体，识别到它们即进入展品介绍。
 * 文物信息只采用项目内已有的表述（解说词与热点），未核实项沿用热点里的展品观察，不在此处补写。
 * points 是底图上的百分比坐标，标注位置为示意。
 */
export const EXHIBITS = [
  {
    productId: '01',
    heroId: 'collection-hero',
    name: '伏鸟双尾青铜虎',
    meta: '江西省博物馆藏 · 商代青铜器',
    summary: '背上的小鸟与卷曲双尾，形成鲜明的轮廓。',
    modelImage: 'assets/renders/01_exhibit.webp',
    modelImageAlt: '伏鸟双尾青铜虎的三维模型',
    flatImage: 'assets/awakening/flat-tiger-bird.webp',
    flatImageAlt: '伏鸟双尾青铜虎的扁平图形：虎背伏鸟、卷曲双尾与云雷纹',
    note: '扁平图形为项目设计演绎，并非文物原状复原；标注位置为示意，三维造型为艺术示意。',
    points: {
      bird: { x: 44, y: 19 },
      tails: { x: 13, y: 49 },
      leiwen: { x: 41, y: 46 },
    },
  },
  {
    productId: '07',
    heroId: 'collection-hero-07',
    portrait: true,
    name: '青花釉里红楼阁谷仓',
    meta: '元代瓷器 · 楼阁式人物谷仓',
    summary: '正面釉里红地墙板，背面上层设人物、下层留题记。',
    modelImage: 'assets/renders/07_granary.webp',
    modelImageAlt: '青花釉里红楼阁谷仓的正视渲染图',
    flatImage: 'assets/renders/07_exhibit.webp',
    flatImageAlt: '青花釉里红楼阁谷仓的正背面图版：正面重檐楼阁与釉里红墙板，背面人物与题记',
    note: '图版由本项目三维模型离线渲染，标注位置为示意；三维造型为艺术示意，光效与纹样描摹属艺术化演绎，并非文物原状复原。',
    points: {
      pavilion: { x: 27, y: 16 },
      redglaze: { x: 24, y: 61 },
      figures: { x: 73, y: 29 },
      inscription: { x: 73, y: 64 },
      base: { x: 23, y: 86 },
    },
  },
  {
    productId: '08',
    heroId: 'collection-hero-08',
    portrait: true,
    name: '双面神人青铜头像',
    meta: '商代青铜器 · 江西新干大洋洲出土',
    summary: '两面相背，共用一对外卷的角。转过半圈，另一双圆目迎面而来。',
    modelImage: 'art/08.webp',
    modelImageAlt: '双面神人青铜头像展示模型',
    flatImage: 'assets/renders/08_exhibit.webp',
    flatImageAlt: '同一模型相隔半圈的两个视角，左图和右图分别显示两张面孔。',
    note: '两幅图由同一展示模型渲染，视角相差半圈。纹理与比例经过艺术处理。',
    points: {
      'mask-horns': { x: 40, y: 10 },
      'mask-eyes': { x: 19, y: 48 },
      'mask-faces': { x: 60, y: 54 },
      'mask-teeth': { x: 75, y: 74 },
    },
  },
];

export const EXHIBIT = EXHIBITS[0];
export const getExhibit = (productId) => EXHIBITS.find((item) => item.productId === productId) || null;
export const isExhibit = (productId) => EXHIBITS.some((item) => item.productId === productId);

/** 2D 展品介绍面板：图形上的标注按钮与下方细节说明联动，不触碰 AR 场景。 */
export function createExhibitIntro({ getHotspots }) {
  const $ = (selector) => document.querySelector(selector);
  const buttons = new Map();
  const cards = new Map();
  let selected = null;
  let productId = EXHIBIT.productId;

  function select(id) {
    if (!cards.has(id)) return;
    selected = id;
    for (const [key, button] of buttons) button.setAttribute('aria-pressed', String(key === id));
    for (const [key, card] of cards) card.classList.toggle('is-active', key === id);
    cards.get(id).scrollIntoView({ block:'nearest' });
  }

  function render(id = productId) {
    const exhibit = getExhibit(id);
    if (!exhibit) return;
    productId = exhibit.productId;
    const image = $('#exhibit-image');
    image.src = exhibit.flatImage;
    image.alt = exhibit.flatImageAlt;
    $('#exhibit-title').textContent = exhibit.name;
    $('#exhibit-meta').textContent = exhibit.meta;
    $('#exhibit-summary').textContent = exhibit.summary;
    $('#exhibit-note').textContent = exhibit.note;
    const points = $('#exhibit-points');
    const list = $('#exhibit-details');
    points.replaceChildren();
    list.replaceChildren();
    buttons.clear();
    cards.clear();
    selected = null;
    for (const [index, hotspot] of (getHotspots(exhibit.productId) || []).entries()) {
      const point = exhibit.points[hotspot.id];
      if (!point) continue;
      const number = String(index + 1);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'exhibit-point';
      button.dataset.exhibitPoint = hotspot.id;
      button.style.left = `${point.x}%`;
      button.style.top = `${point.y}%`;
      button.textContent = number;
      button.setAttribute('aria-label', `查看${hotspot.label}细节`);
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => select(hotspot.id));
      points.appendChild(button);
      buttons.set(hotspot.id, button);

      const card = document.createElement('article');
      card.className = 'exhibit-detail';
      card.dataset.exhibitDetail = hotspot.id;
      const title = document.createElement('h3');
      const badge = document.createElement('span');
      badge.className = 'exhibit-index';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = number;
      const name = document.createElement('span');
      name.textContent = hotspot.label;
      title.append(badge, name);
      const status = document.createElement('span');
      status.className = 'detail-source';
      status.dataset.status = hotspot.sourceStatus || '';
      status.textContent = STATUS_LABELS[hotspot.sourceStatus] || '资料说明';
      title.append(status);
      const copy = document.createElement('p');
      copy.textContent = hotspot.knowledge;
      card.append(title, copy);
      list.appendChild(card);
      cards.set(hotspot.id, card);
    }
  }

  return {
    render,
    select,
    get productId() { return productId; },
    debug:() => ({ productId, points:[...buttons.keys()], cards:cards.size, selected }),
  };
}
