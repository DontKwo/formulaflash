import React from 'react';
import {
  type DocumentModel,
  PREVIEW_BORDER,
  PREVIEW_MUTED_TEXT,
  PREVIEW_STRONG_TEXT,
} from '@formulaflash/core';
import { MathDisplay } from '../MathDisplay.tsx';

export interface ExportPreviewPaneProps {
  allCardsCount: number;
  selectedCount: number;
  docModel: DocumentModel;
}

const PREVIEW_SCALE = 0.68;

export const ExportPreviewPane: React.FC<ExportPreviewPaneProps> = ({
  allCardsCount,
  selectedCount,
  docModel,
}) => (
  <section className="export-studio-preview-pane" aria-label="PDF Live Paged Preview">
    <div className="preview-toolbar">
      <span data-testid="export.studio_counter">
        {selectedCount} of {allCardsCount} cards - {docModel.pages.length} page
        {docModel.pages.length === 1 ? '' : 's'}
      </span>
      {docModel.warnings.length > 0 && (
        <span
          style={{ color: 'var(--warning)', fontWeight: 600, fontSize: 'var(--sz-12)' }}
          data-testid="export.studio_warning_badge"
          title={docModel.warnings.join(' | ')}
        >
          Notice: {docModel.warnings[0]}
        </span>
      )}
    </div>

    <div className="preview-viewport" data-testid="export.studio_preview_viewport">
      {allCardsCount === 0 ? (
        <div style={{ textAlign: 'center', padding: 'var(--sz-40) var(--sz-20)', color: 'var(--text-secondary)' }}>
          <p>This deck has no cards yet to export.</p>
        </div>
      ) : (
        <>
          {docModel.pages.slice(0, 2).map((page) => {
            const pWidth = page.width * PREVIEW_SCALE;
            const pHeight = page.height * PREVIEW_SCALE;
            const headerTop = `${Math.max(4, page.margins.top - 16) * PREVIEW_SCALE}px`;
            const footerBottom = `${Math.max(4, page.margins.bottom - 16) * PREVIEW_SCALE}px`;

            return (
              <div
                key={`preview-page-${page.pageNumber}`}
                className="pdf-preview-page"
                data-testid="export.preview_page"
                data-key={String(page.pageNumber)}
                style={{ width: `${pWidth}px`, height: `${pHeight}px`, minHeight: `${pHeight}px` }}
              >
                {page.headerFooter.headerLeft && (
                  <div
                    style={{
                      position: 'absolute',
                      top: headerTop,
                      left: `${page.margins.left * PREVIEW_SCALE}px`,
                      fontSize: `${7.5 * PREVIEW_SCALE}px`,
                      color: PREVIEW_MUTED_TEXT,
                    }}
                  >
                    {page.headerFooter.headerLeft}
                  </div>
                )}

                {page.headerFooter.headerRight && (
                  <div
                    style={{
                      position: 'absolute',
                      top: headerTop,
                      right: `${page.margins.right * PREVIEW_SCALE}px`,
                      fontSize: `${7.5 * PREVIEW_SCALE}px`,
                      color: PREVIEW_MUTED_TEXT,
                    }}
                  >
                    {page.headerFooter.headerRight}
                  </div>
                )}

                {page.boxes.map((box) => {
                  const orderedElements = [
                    ...box.runs.map((r, i) => ({ kind: 'run' as const, y: r.y, key: `r-${i}`, data: r })),
                    ...box.formulas.map((f, i) => ({ kind: 'formula' as const, y: f.y, key: `f-${i}`, data: f })),
                  ].sort((a, b) => a.y - b.y);

                  return (
                    <div
                      key={box.id}
                      data-testid="preview.box"
                      data-key={String(box.id)}
                      style={{
                        position: 'absolute',
                        left: `${box.rect.x * PREVIEW_SCALE}px`,
                        top: `${box.rect.y * PREVIEW_SCALE}px`,
                        width: `${box.rect.width * PREVIEW_SCALE}px`,
                        height: `${box.rect.height * PREVIEW_SCALE}px`,
                        backgroundColor: box.backgroundColor || 'transparent',
                        border: box.borderWidth
                          ? `${Math.max(0.5, box.borderWidth * PREVIEW_SCALE)}px solid ${box.borderColor || PREVIEW_BORDER}`
                          : 'none',
                        borderRadius: `${(box.borderRadius || 0) * PREVIEW_SCALE}px`,
                        padding: `${5 * PREVIEW_SCALE}px`,
                        boxSizing: 'border-box',
                        overflow: 'hidden',
                      }}
                    >
                      {orderedElements.map((item) =>
                        item.kind === 'run' ? (
                          <div
                            key={item.key}
                            style={{
                              fontSize: `${item.data.fontSize * PREVIEW_SCALE}px`,
                              fontWeight: item.data.style === 'bold' ? 700 : 400,
                              fontStyle: item.data.style === 'italic' ? 'italic' : 'normal',
                              color: item.data.color,
                              lineHeight: 1.15,
                              whiteSpace: 'normal',
                              wordBreak: 'break-word',
                            }}
                          >
                            {item.data.text}
                          </div>
                        ) : (
                          <div
                            key={item.key}
                            style={{
                              margin: `${2 * PREVIEW_SCALE}px 0`,
                              fontSize: `${item.data.fontSize * PREVIEW_SCALE}px`,
                              color: PREVIEW_STRONG_TEXT,
                              maxWidth: '100%',
                              overflowX: 'hidden',
                            }}
                          >
                            <MathDisplay latex={item.data.latex} display={false} />
                          </div>
                        )
                      )}
                    </div>
                  );
                })}

                {page.headerFooter.footerLeft && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: footerBottom,
                      left: `${page.margins.left * PREVIEW_SCALE}px`,
                      fontSize: `${7.5 * PREVIEW_SCALE}px`,
                      color: PREVIEW_MUTED_TEXT,
                    }}
                  >
                    {page.headerFooter.footerLeft}
                  </div>
                )}

                {page.headerFooter.footerRight && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: footerBottom,
                      right: `${page.margins.right * PREVIEW_SCALE}px`,
                      fontSize: `${7.5 * PREVIEW_SCALE}px`,
                      color: PREVIEW_MUTED_TEXT,
                    }}
                  >
                    {page.headerFooter.footerRight}
                  </div>
                )}
              </div>
            );
          })}
          {docModel.pages.length > 2 && (
            <div style={{ textAlign: 'center', padding: 'var(--sz-8)', fontSize: 'var(--sz-12)', color: 'var(--text-secondary)' }}>
              Showing live preview of first 2 pages ({docModel.pages.length} total pages in full PDF).
            </div>
          )}
        </>
      )}
    </div>
  </section>
);
