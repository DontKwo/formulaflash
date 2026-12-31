import React from 'react';

export interface CardBulkPasteFormProps {
  bulkDelimiter: string;
  setBulkDelimiter: (delimiter: string) => void;
  bulkText: string;
  setBulkText: (text: string) => void;
  onClose: () => void;
  onOpenImport?: (initialText?: string) => void;
  onSubmitBulk: () => void;
}

export const CardBulkPasteForm: React.FC<CardBulkPasteFormProps> = ({
  bulkDelimiter,
  setBulkDelimiter,
  bulkText,
  setBulkText,
  onClose,
  onOpenImport,
  onSubmitBulk,
}) => (
  <div className="modal-form" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-14)' }}>
    <div className="input-group">
      <label htmlFor="creator.bulk_delimiter_select">Separator between Term & Equation</label>
      <select
        id="creator.bulk_delimiter_select"
        data-testid="creator.bulk_delimiter_select"
        value={bulkDelimiter}
        onChange={(e) => setBulkDelimiter(e.target.value)}
      >
        <option value="\t">Tab (Default Quizlet / Spreadsheet paste)</option>
        <option value=",">Comma (,)</option>
        <option value=";">Semicolon (;)</option>
        <option value="|">Pipe (|)</option>
        <option value=" - ">Hyphen with spaces ( - )</option>
      </select>
    </div>

    <div className="input-group">
      <label htmlFor="creator.bulk_textarea">Paste Cards (One card per line)</label>
      <textarea
        id="creator.bulk_textarea"
        data-testid="creator.bulk_textarea"
        value={bulkText}
        onChange={(e) => setBulkText(e.target.value)}
        placeholder={'Ideal Gas Law\tPV = nRT\nKinetic Energy\tE = \\frac{1}{2}mv^2\nOhm\'s Law\tV = IR'}
        rows={8}
        style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--sz-14)' }}
      />
      <span className="input-helper">
        Format: Term &lt;delimiter&gt; Equation [&lt;delimiter&gt; Hint &lt;delimiter&gt; Explanation &lt;delimiter&gt; Cheat Sheet Note]
      </span>
    </div>

    <div className="modal-actions" style={{ justifyContent: 'space-between', marginTop: 'var(--sz-12)', flexWrap: 'wrap' }}>
      <button type="button" data-testid="creator.bulk_cancel_btn" className="btn-secondary" onClick={onClose}>
        Cancel
      </button>
      <div style={{ display: 'flex', gap: 'var(--sz-8)', flex: 1, justifyContent: 'flex-end' }}>
        {onOpenImport && (
          <button
            type="button"
            data-testid="creator.bulk_open_importer_btn"
            className="btn-secondary"
            onClick={(): void => {
              onClose();
              onOpenImport(bulkText);
            }}
          >
            File & Preview Importer
          </button>
        )}
        <button
          type="button"
          data-testid="creator.bulk_submit_btn"
          className="btn-primary ui-pulse-confirm"
          onClick={onSubmitBulk}
          disabled={!bulkText.trim()}
        >
          Import Cards
        </button>
      </div>
    </div>
  </div>
);
