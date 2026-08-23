import type { Question } from "./types";

export const QUESTIONS: Question[] = [
  {
    id: "poem-1", category: "诗词大会", type: "fill",
    prompt: "海内存知己，________。", hint: "王勃《送杜少府之任蜀州》",
    answers: ["天涯若比邻"], explanation: "出自唐代王勃《送杜少府之任蜀州》。",
    timeLimit: 15, difficulty: 1,
  },
  {
    id: "idiom-1", category: "成语玩家", type: "fill",
    prompt: "把成语补完整：一鼓作____", answers: ["气"],
    explanation: "一鼓作气：趁劲头大的时候一口气完成。", timeLimit: 10, difficulty: 1,
  },
  {
    id: "idiom-2", category: "成语玩家", type: "fill",
    prompt: "把成语补完整：按图索____", answers: ["骥"],
    explanation: "骥指好马，比喻按照线索寻找。", timeLimit: 12, difficulty: 2,
  },
  {
    id: "riddle-1", category: "脑洞急转弯", type: "riddle",
    prompt: "什么东西越洗越脏？", hint: "生活中常见",
    answers: ["水", "洗东西的水", "脏水"], explanation: "水在清洗其他物品后会变脏。",
    timeLimit: 15, difficulty: 1,
  },
  {
    id: "riddle-2", category: "脑洞急转弯", type: "riddle",
    prompt: "什么门永远关不上？", answers: ["球门", "足球门", "球场的球门"],
    explanation: "球门没有门扇，自然关不上。", timeLimit: 15, difficulty: 1,
  },
  {
    id: "culture-1", category: "中华文化", type: "short",
    prompt: "写出中国四大发明中的任意两项。",
    keywords: [
      { words: ["造纸术", "造纸"], score: 50 },
      { words: ["印刷术", "活字印刷"], score: 50 },
      { words: ["火药"], score: 50 },
      { words: ["指南针", "司南"], score: 50 }
    ],
    passScore: 100, explanation: "四大发明是造纸术、印刷术、火药和指南针。写出任意两项即可满分。",
    timeLimit: 20, difficulty: 1,
  },
  {
    id: "science-1", category: "科学脑洞", type: "short",
    prompt: "植物进行光合作用，常见的必要条件或原料有哪些？写出三项。",
    keywords: [
      { words: ["光", "阳光", "光照"], score: 34 },
      { words: ["水", "h2o"], score: 33 },
      { words: ["二氧化碳", "co2"], score: 33 },
      { words: ["叶绿体", "叶绿素"], score: 33 }
    ],
    passScore: 90, explanation: "常见要点包括光、水、二氧化碳以及含叶绿体的绿色组织。",
    timeLimit: 22, difficulty: 2,
  },
  {
    id: "history-1", category: "历史线索", type: "riddle",
    prompt: "他写下《史记》，又被后世称为“太史公”。他是谁？",
    answers: ["司马迁", "太史公司马迁"], explanation: "司马迁创作了中国第一部纪传体通史《史记》。",
    timeLimit: 16, difficulty: 1,
  },
  {
    id: "estimate-1", category: "最强估算王", type: "estimate",
    prompt: "中国长城现存和历代修筑总长度约多少公里？",
    hint: "答案约为两万公里", target: 21196, tolerance: 6000,
    explanation: "国家文物局公布的明长城及历代长城资源总长度约 21196.18 公里。越接近得分越高。",
    timeLimit: 18, difficulty: 2,
  },
  {
    id: "estimate-2", category: "最强估算王", type: "estimate",
    prompt: "一副不含大小王的扑克牌共有多少张？",
    target: 52, tolerance: 12, explanation: "四种花色，每种 13 张，共 52 张。",
    timeLimit: 10, difficulty: 1,
  },
  {
    id: "word-1", category: "汉字侦探", type: "riddle",
    prompt: "一口咬掉牛尾巴，猜一个汉字。", answers: ["告"],
    explanation: "“牛”字去掉尾部，再加一个“口”，组成“告”。", timeLimit: 15, difficulty: 2,
  },
  {
    id: "life-1", category: "生活万花筒", type: "short",
    prompt: "如果油锅突然起火，可以采取哪些安全处理方式？写出一项即可。",
    keywords: [
      { words: ["锅盖", "盖上锅盖", "盖住"], score: 100 },
      { words: ["关火", "关闭燃气", "切断火源"], score: 100 },
      { words: ["灭火毯"], score: 100 }
    ],
    passScore: 100, explanation: "应先关火，并用锅盖或灭火毯隔绝空气；切勿向油锅泼水。",
    timeLimit: 18, difficulty: 1,
  },
  {
    id: "geography-1", category: "山河中国", type: "fill",
    prompt: "“五岳归来不看山，黄山归来不看岳”中的黄山位于____省。",
    answers: ["安徽", "安徽省"], explanation: "黄山位于安徽省南部黄山市境内。",
    timeLimit: 14, difficulty: 1,
  },
  {
    id: "classic-1", category: "名著江湖", type: "riddle",
    prompt: "“大闹天宫”的主角是谁？", answers: ["孙悟空", "齐天大圣", "美猴王"],
    explanation: "《西游记》中孙悟空自封齐天大圣，并大闹天宫。", timeLimit: 12, difficulty: 1,
  },
  {
    id: "tech-1", category: "科技新知", type: "fill",
    prompt: "计算机中，CPU 的中文名称通常是________。",
    answers: ["中央处理器", "中央处理单元"], explanation: "CPU 是 Central Processing Unit 的缩写。",
    timeLimit: 15, difficulty: 1,
  },
  {
    id: "poem-2", category: "诗词大会", type: "fill", prompt: "但愿人长久，________。",
    answers: ["千里共婵娟"], explanation: "出自苏轼《水调歌头·明月几时有》。", timeLimit: 14, difficulty: 1,
  },
  {
    id: "poem-3", category: "诗词大会", type: "fill", prompt: "山重水复疑无路，________。",
    answers: ["柳暗花明又一村"], explanation: "出自陆游《游山西村》。", timeLimit: 15, difficulty: 1,
  },
  {
    id: "poem-4", category: "诗词大会", type: "fill", prompt: "人生自古谁无死？________。",
    answers: ["留取丹心照汗青"], explanation: "出自文天祥《过零丁洋》。", timeLimit: 15, difficulty: 2,
  },
  {
    id: "poem-5", category: "诗词大会", type: "fill", prompt: "接天莲叶无穷碧，________。",
    answers: ["映日荷花别样红"], explanation: "出自杨万里《晓出净慈寺送林子方》。", timeLimit: 15, difficulty: 2,
  },
  {
    id: "idiom-3", category: "成语玩家", type: "fill", prompt: "把成语补完整：画龙点____。",
    answers: ["睛"], explanation: "画龙点睛比喻在关键处点明要旨，使内容生动有力。", timeLimit: 10, difficulty: 1,
  },
  {
    id: "idiom-4", category: "成语玩家", type: "fill", prompt: "把成语补完整：破釜沉____。",
    answers: ["舟"], explanation: "破釜沉舟比喻下定决心，不留退路。", timeLimit: 10, difficulty: 1,
  },
  {
    id: "idiom-5", category: "成语玩家", type: "riddle", prompt: "一个人同时用两支笔写字，猜一个成语。",
    answers: ["双管齐下"], explanation: "两支笔就是“双管”，同时落笔便是“齐下”。", timeLimit: 16, difficulty: 2,
  },
  {
    id: "riddle-3", category: "脑洞急转弯", type: "riddle", prompt: "什么布剪不断？",
    answers: ["瀑布"], explanation: "瀑布虽然有个“布”字，却不是布料。", timeLimit: 12, difficulty: 1,
  },
  {
    id: "riddle-4", category: "脑洞急转弯", type: "riddle", prompt: "什么东西有牙齿，却从来不吃饭？",
    answers: ["梳子", "齿轮"], explanation: "梳子有梳齿，齿轮也有齿，但都不会吃饭。", timeLimit: 14, difficulty: 1,
  },
  {
    id: "riddle-5", category: "脑洞急转弯", type: "riddle", prompt: "什么东西明明是你的，别人却比你用得更多？",
    answers: ["名字", "姓名", "你的名字"], explanation: "别人称呼你时，会比你自己更频繁地使用你的名字。", timeLimit: 15, difficulty: 1,
  },
  {
    id: "riddle-6", category: "脑洞急转弯", type: "riddle", prompt: "什么东西打破了，大家反而会高兴？",
    answers: ["纪录", "记录", "世界纪录", "比赛纪录"], explanation: "刷新或打破纪录通常值得庆祝。", timeLimit: 15, difficulty: 1,
  },
  {
    id: "word-2", category: "汉字侦探", type: "riddle", prompt: "一人一张口，口下长只手，猜一个汉字。",
    answers: ["拿"], explanation: "“人、一、口、手”等部件组合可构成“拿”字。", timeLimit: 16, difficulty: 2,
  },
  {
    id: "word-3", category: "汉字侦探", type: "riddle", prompt: "一边是红，一边是绿；一边喜风，一边喜雨。猜一个汉字。",
    answers: ["秋"], explanation: "“秋”左边是禾，喜雨；右边是火，喜风。", timeLimit: 18, difficulty: 2,
  },
  {
    id: "word-4", category: "汉字侦探", type: "riddle", prompt: "七十二小时，猜一个汉字。",
    answers: ["晶"], explanation: "七十二小时等于三日，三个“日”组成“晶”。", timeLimit: 15, difficulty: 2,
  },
  {
    id: "culture-2", category: "中华文化", type: "short", prompt: "写出十二生肖中的任意三种动物。",
    keywords: [
      { words: ["鼠", "老鼠"], score: 34 }, { words: ["牛"], score: 34 }, { words: ["虎", "老虎"], score: 34 }, { words: ["兔", "兔子"], score: 34 },
      { words: ["龙"], score: 34 }, { words: ["蛇"], score: 34 }, { words: ["马"], score: 34 }, { words: ["羊"], score: 34 },
      { words: ["猴", "猴子"], score: 34 }, { words: ["鸡"], score: 34 }, { words: ["狗"], score: 34 }, { words: ["猪"], score: 34 }
    ], passScore: 100, explanation: "十二生肖依次为鼠、牛、虎、兔、龙、蛇、马、羊、猴、鸡、狗、猪。", timeLimit: 20, difficulty: 1,
  },
  {
    id: "culture-3", category: "中华文化", type: "short", prompt: "中国传统的“文房四宝”有哪些？写出任意两项。",
    keywords: [{ words: ["笔", "毛笔"], score: 50 }, { words: ["墨"], score: 50 }, { words: ["纸", "宣纸"], score: 50 }, { words: ["砚", "砚台"], score: 50 }],
    passScore: 100, explanation: "文房四宝通常指笔、墨、纸、砚。", timeLimit: 18, difficulty: 1,
  },
  {
    id: "science-2", category: "科学脑洞", type: "short", prompt: "水的三种常见物态是什么？",
    keywords: [{ words: ["固态", "冰"], score: 34 }, { words: ["液态", "水"], score: 34 }, { words: ["气态", "水蒸气"], score: 34 }],
    passScore: 100, explanation: "水常见为固态、液态和气态，分别可表现为冰、水和水蒸气。", timeLimit: 18, difficulty: 1,
  },
  {
    id: "science-3", category: "科学脑洞", type: "short", prompt: "列出两种生活中常见的可再生能源。",
    keywords: [{ words: ["太阳能", "光伏"], score: 50 }, { words: ["风能", "风力"], score: 50 }, { words: ["水能", "水力"], score: 50 }, { words: ["地热能", "地热"], score: 50 }, { words: ["潮汐能", "潮汐"], score: 50 }, { words: ["生物质能", "生物质"], score: 50 }],
    passScore: 100, explanation: "太阳能、风能、水能、地热能、潮汐能和生物质能等都可再生。", timeLimit: 20, difficulty: 2,
  },
  {
    id: "life-2", category: "生活万花筒", type: "short", prompt: "发现有人触电时，首先可以采取哪些安全措施？写出一项。",
    keywords: [{ words: ["断电", "切断电源", "关闭电源", "拉闸"], score: 100 }, { words: ["绝缘物", "绝缘工具", "干木棍"], score: 100 }, { words: ["呼叫急救", "拨打120", "120"], score: 100 }],
    passScore: 100, explanation: "应先确保自身安全，立即切断电源；无法断电时用绝缘物使其脱离电源，并呼叫急救。不要徒手接触。", timeLimit: 20, difficulty: 2,
  },
  {
    id: "history-2", category: "历史线索", type: "riddle", prompt: "“先天下之忧而忧，后天下之乐而乐”出自哪位文学家？",
    answers: ["范仲淹"], explanation: "名句出自范仲淹《岳阳楼记》。", timeLimit: 15, difficulty: 1,
  },
  {
    id: "history-3", category: "历史线索", type: "riddle", prompt: "被称为“诗圣”，代表作有“三吏”“三别”的唐代诗人是谁？",
    answers: ["杜甫"], explanation: "杜甫被后世尊为“诗圣”，其诗有“诗史”之称。", timeLimit: 15, difficulty: 1,
  },
  {
    id: "history-4", category: "历史线索", type: "fill", prompt: "中国古代第一部纪传体通史是《____》。",
    answers: ["史记"], explanation: "《史记》由西汉司马迁撰写。", timeLimit: 13, difficulty: 1,
  },
  {
    id: "geography-2", category: "山河中国", type: "fill", prompt: "中国面积最大的淡水湖是____湖。",
    answers: ["鄱阳", "鄱阳湖"], explanation: "鄱阳湖位于江西省，是中国面积最大的淡水湖。", timeLimit: 14, difficulty: 2,
  },
  {
    id: "geography-3", category: "山河中国", type: "fill", prompt: "长江发源于青藏高原的____山脉。",
    answers: ["唐古拉", "唐古拉山", "唐古拉山脉"], explanation: "长江源头位于唐古拉山脉主峰各拉丹冬雪山附近。", timeLimit: 16, difficulty: 2,
  },
  {
    id: "classic-2", category: "名著江湖", type: "riddle", prompt: "《红楼梦》中“金陵十二钗”之一、住在潇湘馆的人物是谁？",
    answers: ["林黛玉", "黛玉"], explanation: "林黛玉号潇湘妃子，居住在大观园潇湘馆。", timeLimit: 16, difficulty: 2,
  },
  {
    id: "classic-3", category: "名著江湖", type: "riddle", prompt: "《三国演义》中“桃园三结义”的三人是谁？",
    answers: ["刘备关羽张飞", "刘备、关羽、张飞", "刘关张"], explanation: "桃园结义的三人是刘备、关羽和张飞。", timeLimit: 18, difficulty: 1,
  },
  {
    id: "estimate-3", category: "最强估算王", type: "estimate", prompt: "地球赤道周长大约是多少公里？",
    hint: "答案在四万公里左右", target: 40075, tolerance: 10000, explanation: "地球赤道周长约 40075 公里。", timeLimit: 16, difficulty: 2,
  },
  {
    id: "estimate-4", category: "最强估算王", type: "estimate", prompt: "正常年份一年有多少小时？",
    target: 8760, tolerance: 1200, explanation: "平年有 365 天，即 365×24=8760 小时。", timeLimit: 14, difficulty: 1,
  },
  {
    id: "estimate-5", category: "最强估算王", type: "estimate", prompt: "成年人的骨骼通常约有多少块？",
    hint: "答案在两百块左右", target: 206, tolerance: 45, explanation: "典型成年人的骨骼通常记为 206 块，个体可能略有差异。", timeLimit: 14, difficulty: 1,
  },
  {
    id: "estimate-6", category: "最强估算王", type: "estimate", prompt: "光在真空中每秒大约传播多少公里？",
    hint: "约三十万公里", target: 299792, tolerance: 70000, explanation: "真空光速约为每秒 299792.458 公里。", timeLimit: 17, difficulty: 2,
  },
  {
    id: "tech-2", category: "科技新知", type: "fill", prompt: "网址开头常见的 HTTPS 中，字母 S 表示____。",
    answers: ["安全", "secure", "安全的"], explanation: "HTTPS 中的 S 来自 Secure，表示通过加密连接传输。", timeLimit: 15, difficulty: 1,
  },
  {
    id: "tech-3", category: "科技新知", type: "short", prompt: "为账号设置强密码时，通常可以混合哪些字符类型？写出三类。",
    keywords: [{ words: ["大写字母", "大写"], score: 34 }, { words: ["小写字母", "小写"], score: 34 }, { words: ["数字"], score: 34 }, { words: ["符号", "特殊字符", "标点"], score: 34 }],
    passScore: 100, explanation: "较强密码通常具有足够长度，并混合大小写字母、数字和特殊字符；不同网站规则会有差异。", timeLimit: 20, difficulty: 1,
  },
  {
    id: "logic-1", category: "逻辑推理", type: "riddle", prompt: "有三只猫，三分钟抓三只老鼠。按同样速度，九只猫抓九只老鼠要几分钟？",
    answers: ["3分钟", "三分钟", "3", "三"], explanation: "每只猫三分钟抓一只老鼠，九只猫同时行动仍只需要三分钟。", timeLimit: 16, difficulty: 2,
  },
  {
    id: "logic-2", category: "逻辑推理", type: "riddle", prompt: "桌上有 5 支点燃的蜡烛，吹灭 2 支，最后还剩几支蜡烛？",
    answers: ["2支", "两支", "2", "两"], explanation: "没吹灭的 3 支会继续燃尽，吹灭的 2 支最终保留下来。", timeLimit: 17, difficulty: 2,
  },
  {
    id: "food-1", category: "舌尖常识", type: "fill", prompt: "制作传统豆腐，主要原料通常是____。",
    answers: ["大豆", "黄豆", "豆浆"], explanation: "传统豆腐通常由大豆磨浆后，经凝固、压制制成。", timeLimit: 13, difficulty: 1,
  },
  {
    id: "nature-1", category: "自然万象", type: "riddle", prompt: "会变色、眼睛能独立转动，并常用长舌捕食昆虫的动物是什么？",
    answers: ["变色龙"], explanation: "变色龙以体色变化、可独立转动的眼睛和快速伸出的舌头闻名。", timeLimit: 15, difficulty: 1,
  },
  {
    id: "language-1", category: "语言妙趣", type: "fill", prompt: "“不入虎穴，焉得虎____。”",
    answers: ["子"], explanation: "完整俗语是“不入虎穴，焉得虎子”。", timeLimit: 10, difficulty: 1,
  }
];

export function questionDeck(count = 7): Question[] {
  const copy = [...QUESTIONS];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}
