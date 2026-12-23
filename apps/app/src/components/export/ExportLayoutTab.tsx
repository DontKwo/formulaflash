import React from 'react';
import type { ExportOptions } from '@formulaflash/core';

export interface ExportLayoutTabProps {
  options: ExportOptions;
  setOptions: React.Dispatch<React.SetStateAction<ExportOptions>>;
}

export const ExportLayoutTab: React.FC<ExportLayoutTabProps> = ({ options, setOptions }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sz-16)' }}>
    <div className="input-group">
      <label htmlFor="layout.pagesize_select">Page Size</label>
      <select
        id="layout.pagesize_select"
        data-testid="layout.pagesize_select"
        value={options.pageSize}
        onChange={(e) =>
          setOptions((prev) => ({ ...prev, pageSize: e.target.value as ExportOptions['pageSize'] }))
        }
      >
        <option value="A4">A4 (210 x 297 mm)</option>
        <option value="Letter">Letter (8.5 x 11 in)</option>
        <option value="A5">A5 (148 x 210 mm)</option>
        <option value="Legal">Legal (8.5 x 14 in)</option>
      </select>
    </div>

    <div className="input-group">
      <label>Orientation</label>
      <div className="segmented-control">
        <button
          type="button"
          data-testid="layout.orient_portrait_btn"
          className={`segmented-btn ${options.orientation === 'portrait' ? 'active' : ''}`}
          onClick={() => setOptions((prev) => ({ ...prev, orientation: 'portrait' }))}
        >
          Portrait
        </button>
        <button
          type="button"
          data-testid="layout.orient_landscape_btn"
          className={`segmented-btn ${options.orientation === 'landscape' ? 'active' : ''}`}
          onClick={() => setOptions((prev) => ({ ...prev, orientation: 'landscape' }))}
        >
          Landscape
        </button>
      </div>
    </div>

    <div className="input-group">
      <label htmlFor="layout.margins_select">Margins</label>
      <select
        id="layout.margins_select"
        data-testid="layout.margins_select"
        value={options.marginPreset}
        onChange={(e) =>
          setOptions((prev) => ({ ...prev, marginPreset: e.target.value as ExportOptions['marginPreset'] }))
        }
      >
        <option value="narrow">Narrow (28 pt header-safe)</option>
        <option value="normal">Normal (38 pt)</option>
        <option value="wide">Wide (54 pt)</option>
      </select>
    </div>

    <div className="input-group">
      <label htmlFor="layout.columns_select">Number of Columns (1 to 6)</label>
      <select
        id="layout.columns_select"
        data-testid="layout.columns_select"
        value={options.columns}
        onChange={(e) =>
          setOptions((prev) => ({ ...prev, columns: parseInt(e.target.value, 10) }))
        }
      >
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <option key={n} value={String(n)}>
            {n} {n === 1 ? 'Column' : 'Columns'}
          </option>
        ))}
      </select>
    </div>

    <div className="input-group">
      <label>Fill Order</label>
      <div className="segmented-control">
        <button
          type="button"
          data-testid="layout.fill_down_btn"
          className={`segmented-btn ${options.fillOrder === 'down-columns' ? 'active' : ''}`}
          onClick={() => setOptions((prev) => ({ ...prev, fillOrder: 'down-columns' }))}
        >
          Down Columns
        </button>
        <button
          type="button"
          data-testid="layout.fill_across_btn"
          className={`segmented-btn ${options.fillOrder === 'across-rows' ? 'active' : ''}`}
          onClick={() => setOptions((prev) => ({ ...prev, fillOrder: 'across-rows' }))}
        >
          Across Rows
        </button>
      </div>
    </div>

    <div className="input-group">
      <label htmlFor="layout.container_style_select">Card Container Style</label>
      <select
        id="layout.container_style_select"
        data-testid="layout.container_style_select"
        value={options.containerStyle}
        onChange={(e) =>
          setOptions((prev) => ({
            ...prev,
            containerStyle: e.target.value as ExportOptions['containerStyle'],
          }))
        }
      >
        <option value="boxed">Boxed (Border + Radius)</option>
        <option value="ruled">Ruled (Bottom Divider)</option>
        <option value="shaded">Shaded (Subtle Background)</option>
        <option value="plain">Plain (No Container)</option>
      </select>
    </div>

    <div className="settings-group">
      <div className="settings-row">
        <div className="settings-label-group">
          <span id="label-group-cat" className="settings-label">Group Under Category Headings</span>
          <span className="settings-desc">Insert category title banners above grouped cards</span>
        </div>
        <label className="switch">
          <input
            type="checkbox"
            data-testid="layout.group_categories_toggle"
            aria-labelledby="label-group-cat"
            checked={options.groupByCategory}
            onChange={(e) => setOptions((prev) => ({ ...prev, groupByCategory: e.target.checked }))}
          />
          <span className="switch-slider" />
        </label>
      </div>

      <div className="settings-row">
        <div className="settings-label-group">
          <label htmlFor="layout.fit_pages_input" className="settings-label">Fit to N Pages Mode</label>
          <span className="settings-desc">Auto-adjust scale to fit target page count</span>
        </div>
        <input
          id="layout.fit_pages_input"
          type="number"
          data-testid="layout.fit_pages_input"
          min="1"
          max="20"
          placeholder="Off"
          value={options.fitToPageCount || ''}
          onWheel={(e) => e.currentTarget.blur()}
          onChange={(e) => {
            const parsedPageCount = e.target.value ? parseInt(e.target.value, 10) : undefined;
            setOptions((prev) => ({ ...prev, fitToPageCount: parsedPageCount }));
          }}
          style={{ width: 'var(--sz-80)', minHeight: 'var(--sz-36)', height: 'var(--sz-36)' }}
        />
      </div>
    </div>
  </div>
);
