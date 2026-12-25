import React from "react";
import { type CheckItem, type Report, type Status, dateOf, isProblem, problemsOf, verdict } from "../lib/report";

const WORD: Record<Status, string> = { pass: "Fine", warn: "Smaller", fail: "Serious", info: "For information", skip: "Not scored" };

export function Sheet({ report }: { report: Report }) {
  return (
    <div className="sheet">
      <div className="sheet-top">
        <div>
          <p className="sheet-host">{report.host}</p>
          <p className="sheet-meta">
            {dateOf(report.checkedAt)}. {report.pagesRead} {report.pagesRead === 1 ? "page" : "pages"} read, {report.linksChecked} links checked.
          </p>
        </div>
        <p className="sheet-score">
          <strong>{report.score}</strong>
          <span>of 100</span>
        </p>
      </div>
      <Strip checks={report.checks} />
      <p className="sheet-verdict">
        <b>{verdict(report.score)}.</b> {report.counts.fail} serious, {report.counts.warn} smaller, {report.counts.pass} fine.
      </p>
      <ul className="bars">
        {report.groups.map((g) => (
          <li key={g.id}>
            <span>{g.name}</span>
            <span className="bar" aria-hidden="true">
              <i className={g.score === null ? "" : g.score >= 90 ? "pass" : g.score >= 60 ? "warn" : "fail"} style={{ width: `${g.score ?? 0}%` }} />
            </span>
            <b>{g.score ?? "–"}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One mark for each check, in the order of the report. */
export function Strip({ checks }: { checks: CheckItem[] }) {
  return (
    <div className="strip" style={{ gridTemplateColumns: `repeat(${checks.length}, 1fr)` }} role="img" aria-label={`${checks.length} checks: ${checks.filter((c) => c.status === "fail").length} serious, ${checks.filter((c) => c.status === "warn").length} smaller, ${checks.filter((c) => c.status === "pass").length} fine`}>
      {checks.map((c) => (
        <i key={c.id} className={c.status} title={c.title} />
      ))}
    </div>
  );
}

function Problem({ c, n }: { c: CheckItem; n: number }) {
  const total = c.whereTotal ?? c.where?.length ?? 0;
  return (
    <li className={`problem ${c.status}`}>
      <h4>
        {n}. {c.title}
      </h4>
      <p className="tag">
        {WORD[c.status]}
        {c.effort ? `, roughly ${c.effort} to fix` : ""}
      </p>
      <p>{c.detail}</p>
      <p>
        <b>How to fix it:</b> {c.fix}
      </p>
      {c.where?.length ? (
        <ul className="where">
          {c.where.slice(0, 8).map((w) => (
            <li key={w}>{w}</li>
          ))}
          {total > Math.min(8, c.where.length) ? <li>and {total - Math.min(8, c.where.length)} more in the pack</li> : null}
        </ul>
      ) : null}
    </li>
  );
}

export function Findings({ report, children }: { report: Report; children?: React.ReactNode }) {
  const all = problemsOf(report);
  const open = all.filter((c) => !c.locked);
  const locked = all.filter((c) => c.locked);
  return (
    <>
      <div className="findings">
        <h3>{locked.length ? "Fix these first" : "What to fix, in order"}</h3>
        {all.length ? (
          <ol className="problems">
            {open.map((c, i) => (
              <Problem key={c.id} c={c} n={i + 1} />
            ))}
          </ol>
        ) : (
          <p>No problems were found in these checks.</p>
        )}
        {locked.length ? (
          <>
            <h3>{locked.length} more {locked.length === 1 ? "problem" : "problems"}</h3>
            <p className="quiet">The Fix Pack explains each one: what was found, on which pages and how to fix it.</p>
            <ul className="locked">
              {locked.map((c) => (
                <li key={c.id}>
                  <i className={c.status} aria-hidden="true" />
                  <span>{c.title}</span>
                  <small>{WORD[c.status]}{c.whereTotal ? `, ${c.whereTotal} ${c.whereTotal === 1 ? "place" : "places"}` : ""}</small>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
      {children}
      <details className="all">
        <summary>See all {report.checks.length} results</summary>
        {report.groups.map((g) => (
          <div key={g.id}>
            <h4>{g.name}</h4>
            <ul className="results">
              {report.checks.filter((c) => c.group === g.id).map((c) => (
                <li key={c.id}>
                  <i className={c.status} aria-hidden="true" />
                  <span>
                    {c.title}
                    {c.detail && !isProblem(c) ? <small>{c.detail}</small> : null}
                  </span>
                  <small>{WORD[c.status]}</small>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </details>
      <p className="quiet">The score is our own summary of these checks. It is not a Google score and does not predict rankings.</p>
    </>
  );
}
