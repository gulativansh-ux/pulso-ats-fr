import {
  BorderStyle,
  Document,
  ImageRun,
  LineRuleType,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
  type ISectionOptions,
} from 'docx'
import { BRAND_LOGO_ASPECT, brandLogoAbsoluteUrl } from '../config/brandConfig'
import type { PrepSheetContentBlock, PrepSheetResponse } from './prepSheets'
import { prepSheetDocumentTitle } from './prepSheets'

const SANS = 'Calibri'
const SERIF = 'Georgia'

const ACCENT = '0F766E'
const ACCENT_STRONG = '0D9488'
const TEXT = '111827'
const TEXT_SECONDARY = '374151'
const TEXT_MUTED = '6B7280'
const BORDER = 'E5E7EB'
const BORDER_STRONG = 'D1D5DB'
const SURFACE = 'FCFCFC'
const SURFACE_MUTED = 'F9FAFB'

const DOCX_LOGO_WIDTH = 180

/** Screen CSS px → Word half-points (matches on-screen prep sheet). */
function px(size: number): number {
  return Math.round(size * 1.5)
}

const FONT = {
  eyebrow: px(11),
  title: px(30),
  position: px(17),
  meta: px(13),
  section: px(19),
  body: px(15),
  calloutLabel: px(10),
  callout: px(13),
}

/** Spacing in twips (1pt = 20 twips). */
const SP = {
  xs: 80,
  sm: 120,
  md: 180,
  lg: 240,
  xl: 270,
  xxl: 320,
  section: 480,
  header: 560,
}

const BODY = {
  size: FONT.body,
  spacing: { line: 408, lineRule: LineRuleType.AUTO },
}

/**
 * US Letter (12240) minus page margins (1080×2). Percentage table widths collapse
 * in Gmail/Outlook/Google Docs preview — use DXA + columnWidths instead.
 */
const PAGE_CONTENT_WIDTH = 10080

type DocNode = Paragraph | Table
type CellChild = Paragraph | Table

function fullWidthTable(options: {
  rows: TableRow[]
  marginTop?: number
  columnWidths?: number[]
}): Table {
  const columnWidths = options.columnWidths?.length
    ? options.columnWidths
    : [PAGE_CONTENT_WIDTH]
  const tableWidth = columnWidths.reduce((sum, width) => sum + width, 0)
  return new Table({
    width: { size: tableWidth, type: WidthType.DXA },
    columnWidths,
    layout: TableLayoutType.FIXED,
    margins: options.marginTop ? { top: options.marginTop } : undefined,
    rows: options.rows,
  })
}

function border(color = BORDER, size = 4) {
  return { style: BorderStyle.SINGLE, size, color }
}

function cellBorders(color = BORDER) {
  return {
    top: border(color),
    bottom: border(color),
    left: border(color),
    right: border(color),
  }
}

function cardMargins() {
  return { top: SP.lg, bottom: SP.lg, left: SP.xl, right: SP.xl }
}

function metaMargins() {
  return { top: SP.sm, bottom: SP.sm, left: SP.lg, right: SP.lg }
}

function bodyParagraph(text: string, spacingAfter = SP.md): Paragraph {
  return new Paragraph({
    spacing: { after: spacingAfter, ...BODY.spacing },
    children: [
      new TextRun({
        text,
        size: BODY.size,
        font: SERIF,
        color: TEXT_SECONDARY,
      }),
    ],
  })
}

function sectionHeading(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: SP.section, after: SP.lg },
    border: {
      bottom: { ...border(BORDER_STRONG, 6), space: 1 },
    },
    children: [
      new TextRun({
        text,
        bold: true,
        size: FONT.section,
        font: SANS,
        color: TEXT,
      }),
    ],
  })
}

function blockTitle(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: SP.sm, ...BODY.spacing },
    children: [
      new TextRun({
        text,
        bold: true,
        size: BODY.size,
        font: SANS,
        color: ACCENT,
      }),
    ],
  })
}

function bulletItems(items: string[] | undefined): Paragraph[] {
  if (!items?.length) return []
  const filtered = items.filter((item) => item?.trim())
  return filtered.map((item, index) =>
    new Paragraph({
      bullet: { level: 0 },
      spacing: {
        after: index === filtered.length - 1 ? 0 : SP.sm,
        ...BODY.spacing,
      },
      children: [
        new TextRun({
          text: item.trim(),
          size: BODY.size,
          font: SERIF,
          color: TEXT_SECONDARY,
        }),
      ],
    }),
  )
}

function cardTable(children: CellChild[], marginBefore = SP.xl): Table {
  return fullWidthTable({
    marginTop: marginBefore,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: PAGE_CONTENT_WIDTH, type: WidthType.DXA },
            shading: { fill: SURFACE, type: ShadingType.CLEAR },
            margins: cardMargins(),
            borders: cellBorders(),
            children,
          }),
        ],
      }),
    ],
  })
}

function calloutCell(
  label: 'Avoid' | 'Prefer',
  text: string,
  widthDxA: number,
): TableCell {
  const isAvoid = label === 'Avoid'
  return new TableCell({
    width: { size: widthDxA, type: WidthType.DXA },
    shading: {
      fill: isAvoid ? 'FEF2F2' : 'ECFDF5',
      type: ShadingType.CLEAR,
    },
    margins: { top: SP.md, bottom: SP.md, left: SP.md, right: SP.md },
    borders: cellBorders(isAvoid ? 'FCA5A5' : '86EFAC'),
    children: [
      new Paragraph({
        spacing: { after: SP.xs },
        children: [
          new TextRun({
            text: label.toUpperCase(),
            bold: true,
            size: FONT.calloutLabel,
            font: SANS,
            color: isAvoid ? 'B91C1C' : '047857',
          }),
        ],
      }),
      new Paragraph({
        spacing: BODY.spacing,
        children: [
          new TextRun({
            text,
            size: FONT.callout,
            font: SANS,
            color: isAvoid ? '7F1D1D' : '064E3B',
          }),
        ],
      }),
    ],
  })
}

function calloutsNestedTable(avoid?: string, prefer?: string): Table | null {
  const hasAvoid = Boolean(avoid?.trim())
  const hasPrefer = Boolean(prefer?.trim())
  if (!hasAvoid && !hasPrefer) return null

  // Nested inside card cell padding (SP.xl left+right).
  const nestedWidth = PAGE_CONTENT_WIDTH - SP.xl * 2
  const cells: TableCell[] = []
  let columnWidths: number[]
  if (hasAvoid && hasPrefer) {
    const half = Math.floor(nestedWidth / 2)
    columnWidths = [half, nestedWidth - half]
    cells.push(calloutCell('Avoid', avoid!.trim(), columnWidths[0]))
    cells.push(calloutCell('Prefer', prefer!.trim(), columnWidths[1]))
  } else if (hasAvoid) {
    columnWidths = [nestedWidth]
    cells.push(calloutCell('Avoid', avoid!.trim(), nestedWidth))
  } else {
    columnWidths = [nestedWidth]
    cells.push(calloutCell('Prefer', prefer!.trim(), nestedWidth))
  }

  return fullWidthTable({
    marginTop: SP.md,
    columnWidths,
    rows: [new TableRow({ children: cells })],
  })
}

function metaLabel(text: string): Paragraph {
  return new Paragraph({
    spacing: BODY.spacing,
    children: [
      new TextRun({
        text,
        bold: true,
        size: FONT.meta,
        font: SANS,
        color: TEXT_MUTED,
      }),
    ],
  })
}

function metaValue(text: string): Paragraph {
  return new Paragraph({
    spacing: BODY.spacing,
    children: [
      new TextRun({
        text,
        size: FONT.meta,
        font: SANS,
        color: TEXT,
      }),
    ],
  })
}

function metaTable(interviewerType: string, generated: string): Table {
  const rowBorder = border(BORDER)
  const labelWidth = Math.round(PAGE_CONTENT_WIDTH * 0.32)
  const valueWidth = PAGE_CONTENT_WIDTH - labelWidth
  return fullWidthTable({
    marginTop: SP.lg,
    columnWidths: [labelWidth, valueWidth],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: labelWidth, type: WidthType.DXA },
            shading: { fill: SURFACE_MUTED, type: ShadingType.CLEAR },
            margins: metaMargins(),
            borders: {
              top: rowBorder,
              left: rowBorder,
              bottom: rowBorder,
              right: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
            },
            children: [metaLabel('Interviewer type')],
          }),
          new TableCell({
            width: { size: valueWidth, type: WidthType.DXA },
            shading: { fill: SURFACE_MUTED, type: ShadingType.CLEAR },
            margins: metaMargins(),
            borders: {
              top: rowBorder,
              right: rowBorder,
              bottom: rowBorder,
              left: { style: BorderStyle.NONE, size: 0, color: BORDER },
            },
            children: [metaValue(interviewerType)],
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            width: { size: labelWidth, type: WidthType.DXA },
            shading: { fill: SURFACE_MUTED, type: ShadingType.CLEAR },
            margins: metaMargins(),
            borders: {
              top: { style: BorderStyle.NONE, size: 0, color: BORDER },
              left: rowBorder,
              bottom: rowBorder,
              right: { style: BorderStyle.SINGLE, size: 4, color: BORDER },
            },
            children: [metaLabel('Generated')],
          }),
          new TableCell({
            width: { size: valueWidth, type: WidthType.DXA },
            shading: { fill: SURFACE_MUTED, type: ShadingType.CLEAR },
            margins: metaMargins(),
            borders: {
              top: { style: BorderStyle.NONE, size: 0, color: BORDER },
              right: rowBorder,
              bottom: rowBorder,
              left: { style: BorderStyle.NONE, size: 0, color: BORDER },
            },
            children: [metaValue(generated)],
          }),
        ],
      }),
    ],
  })
}

function contentBlockTable(
  block: PrepSheetContentBlock,
  isFirstInSection: boolean,
): Table | null {
  const cellChildren: CellChild[] = []

  if (block.heading?.trim()) {
    cellChildren.push(blockTitle(block.heading.trim()))
  }
  for (const text of block.paragraphs ?? []) {
    if (text?.trim()) cellChildren.push(bodyParagraph(text.trim()))
  }
  cellChildren.push(...bulletItems(block.bullets))

  const callouts = calloutsNestedTable(block.avoid, block.prefer)
  if (callouts) cellChildren.push(callouts)

  if (!cellChildren.length) return null

  return cardTable(cellChildren, isFirstInSection ? 0 : SP.xl)
}

async function buildLogoParagraph(): Promise<Paragraph | null> {
  try {
    const res = await fetch(brandLogoAbsoluteUrl('light'))
    if (!res.ok) return null
    const data = new Uint8Array(await res.arrayBuffer())
    return new Paragraph({
      spacing: { after: SP.lg },
      children: [
        new ImageRun({
          type: 'png',
          data,
          transformation: {
            width: DOCX_LOGO_WIDTH,
            height: Math.round(DOCX_LOGO_WIDTH / BRAND_LOGO_ASPECT),
          },
        }),
      ],
    })
  } catch {
    return null
  }
}

function contentBlockNodes(
  block: PrepSheetContentBlock,
  isFirstInSection: boolean,
): DocNode[] {
  const table = contentBlockTable(block, isFirstInSection)
  return table ? [table] : []
}

function stepBlock(
  stepTitle: string,
  index: number,
  items: string[] | undefined,
  isFirst: boolean,
): Table {
  const inner: Paragraph[] = [
    new Paragraph({
      spacing: { after: SP.sm, ...BODY.spacing },
      children: [
        new TextRun({
          text: `${index + 1}. `,
          bold: true,
          size: BODY.size,
          font: SANS,
          color: ACCENT_STRONG,
        }),
        new TextRun({
          text: stepTitle,
          bold: true,
          size: BODY.size,
          font: SANS,
          color: TEXT,
        }),
      ],
    }),
    ...bulletItems(items),
  ]

  return cardTable(inner, isFirst ? 0 : SP.lg)
}

async function buildPrepSheetDocChildren(sheet: PrepSheetResponse): Promise<DocNode[]> {
  const content = sheet.content
  const logoParagraph = await buildLogoParagraph()

  if (!content) {
    return [
      ...(logoParagraph ? [logoParagraph] : []),
      bodyParagraph('This prep sheet does not include document content yet.'),
    ]
  }

  const title = prepSheetDocumentTitle(sheet)
  const created = new Date(sheet.created_at).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  const children: DocNode[] = [
    ...(logoParagraph ? [logoParagraph] : []),
    new Paragraph({
      spacing: { after: SP.xs },
      children: [
        new TextRun({
          text: 'INTERVIEW PREPARATION',
          bold: true,
          size: FONT.eyebrow,
          font: SANS,
          color: ACCENT,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: SP.sm },
      children: [
        new TextRun({
          text: title,
          bold: true,
          size: FONT.title,
          font: SERIF,
          color: TEXT,
        }),
      ],
    }),
  ]

  if (content.position?.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: SP.lg },
        children: [
          new TextRun({
            text: content.position.trim(),
            bold: true,
            size: FONT.position,
            font: SANS,
            color: TEXT_SECONDARY,
          }),
        ],
      }),
    )
  }

  children.push(
    metaTable(sheet.interviewer_type, created),
    new Paragraph({
      spacing: { after: SP.header },
      border: {
        bottom: { ...border(ACCENT_STRONG, 12), space: 1 },
      },
    }),
  )

  if (content.about_the_client?.trim()) {
    children.push(
      sectionHeading('About the client'),
      bodyParagraph(content.about_the_client.trim(), 0),
    )
  }

  if (content.what_the_client_values?.length) {
    children.push(sectionHeading('What the client values'))
    content.what_the_client_values.forEach((block, index) => {
      children.push(...contentBlockNodes(block, index === 0))
    })
  }

  if (
    content.what_the_client_expects &&
    (content.what_the_client_expects.intro?.trim() ||
      content.what_the_client_expects.bullets?.length)
  ) {
    children.push(sectionHeading('What the client expects'))
    if (content.what_the_client_expects.intro?.trim()) {
      children.push(bodyParagraph(content.what_the_client_expects.intro.trim()))
    }
    const bullets = bulletItems(content.what_the_client_expects.bullets)
    if (bullets.length) children.push(...bullets)
  }

  if (content.technical_topics_to_prepare?.length) {
    children.push(sectionHeading('Technical topics to prepare'))
    content.technical_topics_to_prepare.forEach((topic, index) => {
      const inner: Paragraph[] = []
      if (topic.category?.trim()) inner.push(blockTitle(topic.category.trim()))
      inner.push(...bulletItems(topic.bullets))
      if (inner.length) {
        children.push(cardTable(inner, index === 0 ? 0 : SP.xl))
      }
    })
  }

  if (content.interview_process_and_structure?.length) {
    children.push(sectionHeading('Interview process and structure'))
    content.interview_process_and_structure.forEach((step, index) => {
      if (step.step?.trim()) {
        children.push(stepBlock(step.step.trim(), index, step.items, index === 0))
      } else if (step.items?.length) {
        children.push(cardTable(bulletItems(step.items), index === 0 ? 0 : SP.lg))
      }
    })
  }

  if (
    content.behavioral_expectations &&
    (content.behavioral_expectations.intro?.trim() ||
      content.behavioral_expectations.bullets?.length)
  ) {
    children.push(sectionHeading('Behavioral expectations'))
    if (content.behavioral_expectations.intro?.trim()) {
      children.push(bodyParagraph(content.behavioral_expectations.intro.trim()))
    }
    const bullets = bulletItems(content.behavioral_expectations.bullets)
    if (bullets.length) children.push(...bullets)
  }

  if (content.practical_tips?.length) {
    children.push(sectionHeading('Practical tips'))
    content.practical_tips.forEach((block, index) => {
      children.push(...contentBlockNodes(block, index === 0))
    })
  }

  return children
}

export function prepSheetDocxFileName(sheet: PrepSheetResponse): string {
  const safeName = prepSheetDocumentTitle(sheet)
    .replace(/[^\w\s-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase()
  return `${safeName || 'prep-sheet'}-${sheet.id}.docx`
}

export async function buildPrepSheetDocxBlob(sheet: PrepSheetResponse): Promise<Blob> {
  const section: ISectionOptions = {
    properties: {
      page: {
        margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 },
      },
    },
    children: await buildPrepSheetDocChildren(sheet),
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: SERIF, size: BODY.size },
          paragraph: { spacing: BODY.spacing },
        },
      },
      paragraphStyles: [
        {
          id: 'ListParagraph',
          name: 'List Paragraph',
          basedOn: 'Normal',
          quickFormat: true,
          run: { font: SERIF, size: BODY.size, color: TEXT_SECONDARY },
          paragraph: { spacing: BODY.spacing },
        },
      ],
    },
    sections: [section],
  })

  return Packer.toBlob(doc)
}

export async function downloadPrepSheetDocx(sheet: PrepSheetResponse): Promise<void> {
  const blob = await buildPrepSheetDocxBlob(sheet)
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = prepSheetDocxFileName(sheet)
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
