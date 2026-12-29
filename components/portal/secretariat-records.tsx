'use client';

import { Fragment, useState, type ReactNode } from 'react';
import { Eye, ChevronDown, ArrowUpDown } from 'lucide-react';

type Column<T> = {
  title: string;
  value: (item: T) => string;
  render?: (item: T) => ReactNode;
};

export function RecordTable<T>({ label, rows, columns, rowKey, details, action, size = 10, searchable = false }: {
  label: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (item: T) => string;
  details?: (item: T) => ReactNode;
  action?: (item: T) => ReactNode;
  size?: number;
  searchable?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState({ index: -1, direction: 1 });
  const [open, setOpen] = useState('');
  const [page, setPage] = useState(1);
  const query = search.toLowerCase().trim();
  const matches = rows.filter(row => !query || columns.some(col => col.value(row).toLowerCase().includes(query)));
  const by = columns[sort.index];
  if (by) matches.sort((a,b) => sort.direction * by.value(a).localeCompare(by.value(b), undefined, {numeric: true, sensitivity: 'base'}));
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const current = Math.min(page, pages);
  const start = (current - 1) * size;
  return <div className="sr-register">
    {searchable && <input type="search" aria-label={'Search ' + label} placeholder={'Search ' + label + '...'}
      value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}/>}
    <div className="sr-scroll" tabIndex={0} role="region" aria-label={label}>
      <table aria-label={label}>
        <thead><tr>{columns.map((col,index) => <th key={col.title} scope="col"
          aria-sort={sort.index !== index ? 'none' : sort.direction === 1 ? 'ascending' : 'descending'}>
          <button type="button" onClick={() => { setPage(1); setSort({index, direction: sort.index === index ? -sort.direction : 1}); }}>
            {col.title}<ArrowUpDown size={12}/>
          </button></th>)}
          {(action || details) && <th scope="col">Actions</th>}
        </tr></thead>
        <tbody>{matches.slice(start,start+size).map(row => {
          const id = rowKey(row);
          return <Fragment key={id}>
            <tr>{columns.map(col => <td key={col.title}>{col.render ? col.render(row) : col.value(row)}</td>)}
              {action ? <td>{action(row)}</td> : details ? <td><button className="sr-view" type="button"
                aria-expanded={open===id} onClick={()=>setOpen(open===id ? '' : id)}>
                {open===id ? <><ChevronDown size={14}/>Hide details</> : <><Eye size={14}/>View details</>}
              </button></td> : null}
            </tr>
            {details && open===id && <tr><td colSpan={columns.length+1}>{details(row)}</td></tr>}
          </Fragment>;
        })}
        {!matches.length && <tr><td colSpan={columns.length + (action || details ? 1 : 0)}>No matching records.</td></tr>}
        </tbody>
      </table>
    </div>
    {pages>1 && <div className="sr-pages"><span>{start+1}-{Math.min(start+size,matches.length)} of {matches.length}</span>
      <button disabled={current===1} onClick={()=>setPage(current-1)}>Previous</button>
      <span>{current} / {pages}</span><button disabled={current===pages} onClick={()=>setPage(current+1)}>Next</button>
    </div>}
  </div>;
}

export function RecordName({title, note}: {title: string; note?: string | null}) {
  return <div className="sr-name"><strong>{title}</strong>{note && <small>{note}</small>}</div>;
}
