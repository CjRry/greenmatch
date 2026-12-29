import { Link } from 'react-router'
import { paths } from '../core/paths'
import { Accordion, ButtonLink, PageHeader } from '../ui'

const more = 'font-bold text-brand-strong hover:underline'

const GROUPS = [
  {
    title: '費用與資料',
    items: [
      { q: '使用綠媒要付費嗎？', a: '不用。平台不向工廠收使用費，不向廠商收費或抽成，也不賣廣告版位。' },
      {
        q: '你們會把我的電費資料給廠商嗎？',
        a: (
          <>
            不會主動寄給任何廠商。電費單健檢填的數字只存在你目前使用的瀏覽器；你按下送出的節能需求才會列在需求市集。{' '}
            <Link to={paths.about()} className={more}>
              看完整的資料與隱私承諾
            </Link>
          </>
        ),
      },
      {
        q: '網站上的公司都是真的嗎？',
        a: '標有「示範」的公司、案件和安裝紀錄是虛構資料，用來展示流程。廠商名錄上方的公開名單則整理自經濟部能源署與 ESCO 公會的公開資料，不是平台的合作廠商。',
      },
    ],
  },
  {
    title: '給工廠',
    items: [
      {
        q: '電費單健檢需要準備什麼？',
        a: (
          <>
            準備一張台電電費單，照著填契約容量、最高需量、功率因數、用電度數和總金額。不用登入。{' '}
            <Link to={paths.billCheckup()} className={more}>
              開始填
            </Link>
          </>
        ),
      },
      { q: '為什麼只推薦 2 家廠商？', a: '讓你比得完，也讓廠商不用白跑。每家都附上推薦理由，最後選誰由你決定。' },
      {
        q: '廠商是怎麼排出來的？',
        a: (
          <>
            先找會做你第一項設備的廠商，再依訓練模型的分數排序；同分時比較專長、距離、實績、評價和規模。付錢不會讓排名往前。{' '}
            <Link to={paths.about()} className={more}>
              看排序方式
            </Link>
          </>
        ),
      },
      { q: '平台能保證省多少電嗎？', a: '不能。沒有進廠量測、看過 12 個月電費單之前，任何節電數字都只是參考。你可以先看同類設備的公開案例花多少、多久回本。' },
      { q: '可以知道能申請哪些補助嗎？', a: '登記需求後，平台會依設備功率和官方公告的門檻，初步比對適用的補助和上限。金額是估算，以主管機關核定為準。' },
    ],
  },
  {
    title: '給節能廠商',
    items: [
      {
        q: '怎麼加入廠商名錄？',
        a: (
          <>
            填公司資料、服務縣市和專長就能登錄，再補上完工實績。{' '}
            <Link to={paths.register('vendor')} className={more}>
              登錄節能廠商
            </Link>
          </>
        ),
      },
      { q: '看到想接的需求，可以直接報價嗎？', a: '先按「我有興趣」讓工廠看到你。每案由平台推薦 2 家，被選上的廠商才進入場勘和報價，不用跟十幾家競標。' },
    ],
  },
]

export default function Faq() {
  return (
    <div className="flex flex-col">
      <PageHeader title="常見問題" description="找不到答案的話，可以從公式出處或試用回饋告訴我們。" breadcrumbs={[{ label: '首頁', to: paths.home() }, { label: '常見問題' }]} />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-14 py-10 sm:py-14">
        {GROUPS.map((g) => (
          <section key={g.title} aria-label={g.title} className="flex flex-col gap-6">
            <h2 className="font-display text-3xl font-bold text-ink">{g.title}</h2>
            <Accordion items={g.items} />
          </section>
        ))}
        <div className="flex flex-wrap gap-3">
          <ButtonLink to={paths.methodology()} variant="secondary" size="lg">
            看公式出處
          </ButtonLink>
        </div>
      </div>
    </div>
  )
}
