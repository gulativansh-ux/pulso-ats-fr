import type { ReactNode } from 'react'
import { LogoMark } from '../../components/brand/LogoMark'
import { useTheme } from '../../theme/ThemeContext'
import type { PrepSheetContentBlock, PrepSheetResponse } from '../../api/prepSheets'
import { prepSheetDocumentTitle } from '../../api/prepSheets'

function BulletList({ items }: { items?: string[] }) {
  if (!items?.length) return null
  const filtered = items.filter((item) => item?.trim())
  if (!filtered.length) return null
  return (
    <ul className="prep-sheet-doc__list">
      {filtered.map((item, index) => (
        <li key={`${item}-${index}`}>{item.trim()}</li>
      ))}
    </ul>
  )
}

function ContentBlock({ block }: { block: PrepSheetContentBlock }) {
  const hasBody =
    block.heading?.trim() ||
    block.paragraphs?.some((p) => p?.trim()) ||
    block.bullets?.some((b) => b?.trim()) ||
    block.avoid?.trim() ||
    block.prefer?.trim()

  if (!hasBody) return null

  return (
    <article className="prep-sheet-doc__block">
      {block.heading?.trim() ? (
        <h3 className="prep-sheet-doc__block-title">{block.heading.trim()}</h3>
      ) : null}
      {block.paragraphs?.map((paragraph, index) =>
        paragraph?.trim() ? (
          <p key={`p-${index}`} className="prep-sheet-doc__paragraph">
            {paragraph.trim()}
          </p>
        ) : null,
      )}
      <BulletList items={block.bullets} />
      {block.avoid?.trim() || block.prefer?.trim() ? (
        <div className="prep-sheet-doc__callouts">
          {block.avoid?.trim() ? (
            <div className="prep-sheet-doc__callout prep-sheet-doc__callout--avoid">
              <span className="prep-sheet-doc__callout-label">Avoid</span>
              <p>{block.avoid.trim()}</p>
            </div>
          ) : null}
          {block.prefer?.trim() ? (
            <div className="prep-sheet-doc__callout prep-sheet-doc__callout--prefer">
              <span className="prep-sheet-doc__callout-label">Prefer</span>
              <p>{block.prefer.trim()}</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

function DocSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="prep-sheet-doc__section">
      <h2 className="prep-sheet-doc__section-title">{title}</h2>
      <div className="prep-sheet-doc__section-body">{children}</div>
    </section>
  )
}

export function PrepSheetDocumentView({ sheet }: { sheet: PrepSheetResponse }) {
  const { theme } = useTheme()
  const logoVariant = theme === 'light' ? 'light' : 'gradient'
  const content = sheet.content
  const title = prepSheetDocumentTitle(sheet)
  const createdLabel = new Date(sheet.created_at).toLocaleString([], {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  if (!content) {
    return (
      <div className="prep-sheet-doc__empty">
        <LogoMark
          variant={logoVariant}
          size={30}
          crossOrigin="anonymous"
          className="prep-sheet-doc__logo"
        />
        This prep sheet does not include document content yet.
      </div>
    )
  }

  return (
    <article className="prep-sheet-doc">
      <header className="prep-sheet-doc__header">
        <LogoMark
          variant={logoVariant}
          size={30}
          crossOrigin="anonymous"
          className="prep-sheet-doc__logo"
        />
        <p className="prep-sheet-doc__eyebrow">Interview preparation</p>
        <h1 className="prep-sheet-doc__title">{title}</h1>
        {content.position?.trim() ? (
          <p className="prep-sheet-doc__position">{content.position.trim()}</p>
        ) : null}
        <dl className="prep-sheet-doc__meta">
          <div className="prep-sheet-doc__meta-row">
            <dt>Interviewer type</dt>
            <dd>{sheet.interviewer_type}</dd>
          </div>
          <div className="prep-sheet-doc__meta-row">
            <dt>Generated</dt>
            <dd>{createdLabel}</dd>
          </div>
        </dl>
      </header>

      {content.about_the_client?.trim() ? (
        <DocSection title="About the client">
          <p className="prep-sheet-doc__paragraph">{content.about_the_client.trim()}</p>
        </DocSection>
      ) : null}

      {content.what_the_client_values?.length ? (
        <DocSection title="What the client values">
          {content.what_the_client_values.map((block, index) => (
            <ContentBlock key={`values-${index}`} block={block} />
          ))}
        </DocSection>
      ) : null}

      {content.what_the_client_expects &&
      (content.what_the_client_expects.intro?.trim() ||
        content.what_the_client_expects.bullets?.length) ? (
        <DocSection title="What the client expects">
          {content.what_the_client_expects.intro?.trim() ? (
            <p className="prep-sheet-doc__paragraph prep-sheet-doc__intro">
              {content.what_the_client_expects.intro.trim()}
            </p>
          ) : null}
          <BulletList items={content.what_the_client_expects.bullets} />
        </DocSection>
      ) : null}

      {content.technical_topics_to_prepare?.length ? (
        <DocSection title="Technical topics to prepare">
          {content.technical_topics_to_prepare.map((topic, index) => (
            <article key={`tech-${index}`} className="prep-sheet-doc__block">
              {topic.category?.trim() ? (
                <h3 className="prep-sheet-doc__block-title">{topic.category.trim()}</h3>
              ) : null}
              <BulletList items={topic.bullets} />
            </article>
          ))}
        </DocSection>
      ) : null}

      {content.interview_process_and_structure?.length ? (
        <DocSection title="Interview process and structure">
          <ol className="prep-sheet-doc__steps">
            {content.interview_process_and_structure.map((step, index) => (
              <li key={`process-${index}`} className="prep-sheet-doc__step">
                <div className="prep-sheet-doc__step-head">
                  <span className="prep-sheet-doc__step-num">{index + 1}.</span>
                  {step.step?.trim() ? (
                    <h3 className="prep-sheet-doc__step-title">{step.step.trim()}</h3>
                  ) : null}
                </div>
                <BulletList items={step.items} />
              </li>
            ))}
          </ol>
        </DocSection>
      ) : null}

      {content.behavioral_expectations &&
      (content.behavioral_expectations.intro?.trim() ||
        content.behavioral_expectations.bullets?.length) ? (
        <DocSection title="Behavioral expectations">
          {content.behavioral_expectations.intro?.trim() ? (
            <p className="prep-sheet-doc__paragraph prep-sheet-doc__intro">
              {content.behavioral_expectations.intro.trim()}
            </p>
          ) : null}
          <BulletList items={content.behavioral_expectations.bullets} />
        </DocSection>
      ) : null}

      {content.practical_tips?.length ? (
        <DocSection title="Practical tips">
          {content.practical_tips.map((block, index) => (
            <ContentBlock key={`tips-${index}`} block={block} />
          ))}
        </DocSection>
      ) : null}
    </article>
  )
}
