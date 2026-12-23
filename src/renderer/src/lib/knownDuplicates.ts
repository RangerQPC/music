import type { TrackRef } from '@shared/types'

/**
 * 2026-12-24 对 ~/Desktop/music 这 272 首本地曲目的核对结果。
 * 同一条录音的多份文件只显示 keep，其余文件名在本地音乐列表里默认不显示。
 * 不移动、不删除任何文件；LocalPage 里的“显示重复项”可以临时看全部。
 * 同名但确属不同版本（TV Size、Movie Size、全长等）不在此清单里。
 * 说明：这是一次性人工核对后的清单，不是实时音频指纹去重；以后新增的文件不会自动匹配。
 */
export interface KnownDuplicateGroup {
  label: string
  keep: string
  hide: string[]
}

export const KNOWN_DUPLICATE_GROUPS: KnownDuplicateGroup[] = [
  {
    "label": "alice",
    "keep": "初音ミク - Alice - 现场版.flac",
    "hide": [
      "Alice (Live) - 初音ミク (初音未来).mp3",
      "初音未来 - Alice [Live].mp3"
    ]
  },
  {
    "label": "aliez",
    "keep": "aLIEz (《ALDNOAH.ZERO》TV动画片尾曲) - 澤野弘之 (さわの ひろゆき).mp3",
    "hide": [
      "澤野弘之 - aLIEz ( TV动画《ALDNOAH.ZERO》ED主题曲_TVアニメ『アルドノア・ゼロ』エンディング・テーマ_核爆神曲).mp3"
    ]
  },
  {
    "label": "aplacenearby",
    "keep": "Lene Marlin(琳恩 玛莲)-A PLACE NEARBY.mp3",
    "hide": [
      "A Place Nearby - Lene Marlin.mp3"
    ]
  },
  {
    "label": "apologize",
    "keep": "Apologize - Timbaland.mp3",
    "hide": [
      "Apologize.mp3"
    ]
  },
  {
    "label": "beginagain",
    "keep": "Taylor Swift - Begin Again.flac",
    "hide": [
      "Taylor Swift - Begin Again.mp3"
    ]
  },
  {
    "label": "braveheart",
    "keep": "brave heart ((TVサイズ)) (《数码宝贝》TV动画插曲) - 宮崎歩.mp3",
    "hide": [
      "宮崎歩 - brave heart ((TVサイズ)).mp3"
    ]
  },
  {
    "label": "can't stop love",
    "keep": "Darin - Can't Stop Love.mp3",
    "hide": [
      "Can't Stop Love - Darin.mp3",
      "darin - can t stop love - 2010.mp3",
      "love.mp3"
    ]
  },
  {
    "label": "fallendown",
    "keep": "Fallen Down (坠落) (CD Full Version) - 早見沙織 (はやみ さおり).mp3",
    "hide": [
      "天降之物 - Fallen Down.mp3"
    ]
  },
  {
    "label": "fromytoy",
    "keep": "from Y to Y (Live) - 初音ミク (初音未来).mp3",
    "hide": [
      "初音未来 - from Y to Y [Live].mp3"
    ]
  },
  {
    "label": "hackingtothegate",
    "keep": "いとうかなこ - Hacking To The Gate.flac",
    "hide": [
      "Hacking to the Gate (《命运石之门》TV动画片头曲) - いとうかなこ (伊藤加奈子).mp3",
      "いとうかなこ - Hacking to the Gate.mp3"
    ]
  },
  {
    "label": "herestonevergrowingup",
    "keep": "Avril Lavigne - Here's To Never Growing Up(1).mp3",
    "hide": [
      "Avril Lavigne - Here's To Never Growing Up.mp3",
      "Here's To Never Growing Up - Avril Lavigne.mp3"
    ]
  },
  {
    "label": "irememberyou",
    "keep": "I remember you - YUI.mp3",
    "hide": [
      "I remember you.mp3",
      "YUI - I remember you.mp3"
    ]
  },
  {
    "label": "releasemysoul",
    "keep": "Release My Soul - Aimee Blackschleger.mp3",
    "hide": [
      "Aimee Blackschleger - Release My Soul.mp3"
    ]
  },
  {
    "label": "repray",
    "keep": "Re_Pray (《死神》TV动画第343-354集片尾曲) - Aimer (エメ).mp3",
    "hide": [
      "死神 - Re_Pray.mp3"
    ]
  },
  {
    "label": "secretbase君がくれたもの",
    "keep": "我们仍未知道那天所看见的花的名字 - Secret Base.mp3",
    "hide": [
      "secret base ~君がくれたもの~ (secret base ～你给我的所有～) (10 years after Ver._bonus track) (《我们仍未知道那天所看见的花的名字。》TV动画片尾曲) - 茅野愛衣 (かやの あい).mp3",
      "オムニバス - secret base ~君がくれたもの~.mp3"
    ]
  },
  {
    "label": "staybymyside",
    "keep": "板野友美 - Stay By My Side(1).mp3",
    "hide": [
      "板野友美 - Stay by my side.mp3"
    ]
  },
  {
    "label": "世界第一的公主殿下",
    "keep": "初音ミク - 世界第一的公主殿下(1).mp3",
    "hide": [
      "世界第一的公主殿下.mp3",
      "初音ミク - 世界第一的公主殿下.mp3"
    ]
  },
  {
    "label": "乱舞のメロディ",
    "keep": "乱舞のメロディ (乱舞的旋律) (《死神》TV动画第292-316集片头曲) - シド (SID).mp3",
    "hide": [
      "死神 - 乱舞のメロディ.mp3"
    ]
  },
  {
    "label": "失恋阵线联盟",
    "keep": "失恋阵线联盟 (《火锅英雄》电影配乐_《我的少女时代》电影插曲_《失恋》国语版_《家有仙妻》电视剧主题曲) - 草蜢.mp3",
    "hide": [
      "草蜢 - 失恋阵线联盟.mp3"
    ]
  },
  {
    "label": "浮梦逍遥",
    "keep": "董贞 - 浮梦逍遥.mp3",
    "hide": [
      "董贞 盛威 - 浮梦逍遥.mp3"
    ]
  },
  {
    "label": "海色",
    "keep": "AKINO - 海色 (TVアニメ「艦隊これくしょん -艦これ-」OPテーマ).mp3",
    "hide": [
      "海色 (《舰队collection》TV动画片头曲) - AKINO (川満愛希信).mp3"
    ]
  },
  {
    "label": "老男孩",
    "keep": "羽泉 - 老男孩.mp3",
    "hide": [
      "老男孩 (Live) - 羽泉.mp3"
    ]
  },
  {
    "label": "那些年",
    "keep": "那些年 (《那些年，我们一起追的女孩》电影主题曲) - 胡夏.mp3",
    "hide": [
      "胡夏 - 那些年.mp3"
    ]
  },
  {
    "label": "鳥の詩",
    "keep": "Lia - 鸟之诗.flac",
    "hide": [
      "鳥の詩 (鸟之诗) (《AIR》TV动画第1-12集片头曲_《AIR》游戏片头曲) - Lia (りあ).mp3"
    ]
  }
]

const hiddenFileNames = new Set(KNOWN_DUPLICATE_GROUPS.flatMap((group) => group.hide))

export function localFileBaseName(track: TrackRef): string {
  if (!track.path) return ''
  const slash = track.path.lastIndexOf('/')
  return slash >= 0 ? track.path.slice(slash + 1) : track.path
}

export function isHiddenDuplicate(track: TrackRef): boolean {
  return track.source === 'local' && hiddenFileNames.has(localFileBaseName(track))
}
