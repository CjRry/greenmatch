import { paths } from '../core/paths'
import type { Role } from '../core/types'

export interface MenuLink {
  to: string
  label: string
}

export interface MenuGroup {
  label: string
  /** Pathnames that belong to this group, for the "you are here" line. */
  match: RegExp[]
  columns: { heading: string; links: MenuLink[] }[]
}

const cases: MenuGroup = {
  label: '案例與成效',
  match: [/^\/library/, /^\/public-cases/],
  columns: [
    {
      heading: '看案例',
      links: [
        { to: paths.library(), label: '案例儲存庫' },
        { to: paths.publicCases(), label: '真實公開案例與回本' },
        { to: paths.library('bill'), label: '電費單健檢範例' },
      ],
    },
    {
      heading: '試著操作',
      links: [
        { to: paths.library('howto'), label: '如何使用' },
        { to: paths.library('demo'), label: '用示範帳號走一遍' },
      ],
    },
  ],
}

const about: MenuGroup = {
  label: '關於綠媒',
  match: [/^\/about/, /^\/methodology/, /^\/faq/],
  columns: [
    {
      heading: '我們是誰',
      links: [
        { to: paths.about(), label: '關於我們與隱私' },
        { to: paths.library('about'), label: '平台現況' },
      ],
    },
    {
      heading: '查證與解答',
      links: [
        { to: paths.methodology(), label: '方法與公式出處' },
        { to: paths.faq(), label: '常見問題' },
      ],
    },
  ],
}

const findVendors: MenuGroup = {
  label: '找廠商',
  match: [/^\/vendors/, /^\/regions/, /^\/needs/],
  columns: [
    {
      heading: '節能廠商',
      links: [
        { to: paths.vendors(), label: '廠商名錄' },
        { to: paths.regions(), label: '依縣市找廠商' },
        { to: paths.needs(), label: '需求市集' },
        { to: paths.register('vendor'), label: '登錄節能廠商' },
      ],
    },
    {
      heading: '依設備找',
      links: [
        { to: paths.vendors({ specialty: 'air_compressor' }), label: '空壓機' },
        { to: paths.vendors({ specialty: 'lighting' }), label: '照明' },
        { to: paths.vendors({ specialty: 'chiller' }), label: '冰水主機' },
        { to: paths.vendors({ specialty: 'motor_vfd' }), label: '馬達／變頻' },
        { to: paths.vendors({ specialty: 'solar_pv' }), label: '太陽能' },
      ],
    },
  ],
}

/** Header menus. A vendor's menu never lists other vendors: their job here is their own cases and needs that fit. */
export function menusFor(role: Role | null, companyId: string | null): MenuGroup[] {
  if (role === 'vendor') {
    return [
      {
        label: '我的工作',
        match: [/^\/me/, /^\/cases/, /^\/vendors/],
        columns: [
          {
            heading: '案件',
            links: [
              { to: paths.home(), label: '廠商工作台' },
              { to: paths.me(), label: '我的資料' },
            ],
          },
          {
            heading: '公司',
            links: [
              { to: paths.vendor(companyId ?? ''), label: '我的系列' },
              { to: paths.profile(), label: '編輯公司資料' },
            ],
          },
        ],
      },
      {
        label: '找案源',
        match: [/^\/needs/, /^\/how-it-works/],
        columns: [
          { heading: '工廠需求', links: [{ to: paths.needs(), label: '需求市集' }] },
          { heading: '合作方式', links: [{ to: paths.howItWorks(), label: '節能改善流程' }] },
        ],
      },
      cases,
      about,
    ]
  }
  const improve: MenuGroup = {
    label: '節能改善',
    match: [/^\/bill-checkup/, /^\/how-it-works/, /^\/new-need/, ...(role ? [] : [/^\/carbon/])],
    columns: [
      {
        heading: '先看懂用電',
        links: [
          { to: paths.billCheckup(), label: '電費單健檢' },
          { to: paths.carbon(), label: '碳盤查' },
        ],
      },
      {
        heading: '再動手改善',
        links: [
          { to: role ? paths.newNeed() : `${paths.register('factory')}&mode=quick`, label: '登記節能需求' },
          { to: paths.howItWorks(), label: '節能改善流程' },
        ],
      },
    ],
  }
  if (role === 'factory') {
    return [
      {
        label: '我的工廠',
        match: [/^\/me/, /^\/cases/, /^\/carbon/],
        columns: [
          {
            heading: '案件',
            links: [
              { to: paths.me(), label: '我的資料' },
              { to: paths.newNeed(), label: '登記需求' },
            ],
          },
          {
            heading: '數據',
            links: [
              { to: paths.profile(), label: '工廠數據' },
              { to: paths.carbon(), label: '碳盤查' },
              { to: paths.carbonEntry(), label: '填寫活動數據' },
            ],
          },
        ],
      },
      improve,
      findVendors,
      cases,
      about,
    ]
  }
  return [improve, findVendors, cases, about]
}
