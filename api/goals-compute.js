const { loadEnv } = require("./_lib/env");
const { getQuery, sendJson } = require("./_lib/http");
const { sbSelect } = require("./_lib/supabase");

const TASKS = [
  { id: "mcs", mode: "count", target: 30 },
  { id: "audit", mode: "count", target: 30 },
  { id: "payer", mode: "hours", target: 8 },
  { id: "jira", mode: "hours", target: 8 },
  { id: "research", mode: "hours", target: 8 },
  { id: "others", mode: "hours", target: 8 },
  { id: "downtime", mode: "hours", target: 8 },
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function ratingLabel(score) {
  if (score >= 4.5) return "Outstanding";
  if (score >= 3.5) return "Exceeds Expectations";
  if (score >= 2.5) return "Meets Expectations";
  if (score >= 1.5) return "Needs Improvement";
  if (score > 0) return "Unsatisfactory";
  return "No Data";
}

function rateHigherBetter(val, t5, t4, t3, t2) {
  if (val == null || Number.isNaN(val)) return 0;
  if (val >= t5) return 5;
  if (val >= t4) return 4;
  if (val >= t3) return 3;
  if (val >= t2) return 2;
  return 1;
}

function rateLowerBetter(val, t5, t4, t3, t2) {
  if (val == null || Number.isNaN(val)) return 0;
  if (val <= t5) return 5;
  if (val <= t4) return 4;
  if (val <= t3) return 3;
  if (val <= t2) return 2;
  return 1;
}

function computeUtilizationPct(entries) {
  if (!entries.length) return { avgUtil: null, days: 0 };
  const byDate = new Map();
  for (const e of entries) {
    if (!e.date) continue;
    if (!byDate.has(e.date)) byDate.set(e.date, []);
    byDate.get(e.date).push(e);
  }
  if (!byDate.size) return { avgUtil: null, days: 0 };

  let totalUtil = 0;
  for (const dayEntries of byDate.values()) {
    let dayUtil = 0;
    for (const t of TASKS) {
      const matching = dayEntries.filter((x) => x.task_type === t.id);
      if (t.mode === "count") {
        const sum = matching.reduce((s, x) => s + (Number(x.count) || 0), 0);
        dayUtil += (sum / t.target) * 100;
      } else {
        const sum = matching.reduce((s, x) => s + (parseFloat(x.hours) || 0), 0);
        dayUtil += (sum / t.target) * 100;
      }
    }
    totalUtil += dayUtil;
  }
  return { avgUtil: totalUtil / byDate.size, days: byDate.size };
}

function makeMetric({
  category,
  metric_key,
  metric_label,
  weightage_pct,
  rating_type,
  achieved,
  rating,
  explanation,
  source,
  weightedOverride,
}) {
  const weighted_score =
    weightedOverride !== undefined
      ? weightedOverride
      : rating > 0
      ? Number(((rating * Math.abs(weightage_pct)) / 100).toFixed(2))
      : null;

  return {
    category,
    metric_key,
    metric_label,
    weightage_pct,
    rating_type,
    achieved,
    rating,
    weighted_score,
    explanation,
    source,
  };
}

module.exports = async function handler(req, res) {
  loadEnv();

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  try {
    const q = getQuery(req);
    const employeeId = parseInt(q.employee_id, 10);
    const year = parseInt(q.year, 10);
    const month = parseInt(q.month, 10);

    if (!employeeId || !year || !month || month < 1 || month > 12) {
      return sendJson(res, 400, {
        error: "Valid employee_id, year, and month (1-12) are required.",
      });
    }

    const empRows = await sbSelect(
      "employees",
      `select=id,name&id=eq.${employeeId}&limit=1`
    );
    const emp = empRows[0];
    if (!emp) {
      return sendJson(res, 404, { error: "Employee not found." });
    }

    const startDate = `${year}-${pad2(month)}-01`;
    const nextMonthYear = month === 12 ? year + 1 : year;
    const nextMonthNum = month === 12 ? 1 : month + 1;
    const endDate = `${nextMonthYear}-${pad2(nextMonthNum)}-01`;
    const encName = encodeURIComponent(emp.name);

    const [entries, audits, dailyInputs, monthlyRows] = await Promise.all([
      sbSelect(
        "entries",
        `employee=eq.${encName}&date=gte.${startDate}&date=lt.${endDate}`
      ).catch(() => []),
      sbSelect(
        "audit_tracker",
        `employee=eq.${encName}&audit_date=gte.${startDate}&audit_date=lt.${endDate}`
      ).catch(() => []),
      sbSelect(
        "goal_daily_inputs",
        `employee_id=eq.${employeeId}&entry_date=gte.${startDate}&entry_date=lt.${endDate}`
      ).catch(() => []),
      sbSelect(
        "goal_monthly_inputs",
        `employee_id=eq.${employeeId}&goal_year=eq.${year}&goal_month=eq.${month}&limit=1`
      ).catch(() => []),
    ]);

    const monthly = monthlyRows[0] || null;
    const now = new Date();
    const daysTotal = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const isCurrentMonth =
      now.getUTCFullYear() === year && now.getUTCMonth() + 1 === month;
    const daysElapsed = isCurrentMonth ? Math.min(now.getUTCDate(), daysTotal) : daysTotal;

    // 1. Utilization
    const { avgUtil, days: loggedDays } = computeUtilizationPct(entries);
    const utilRating = rateHigherBetter(avgUtil, 100, 90, 80, 65);

    // 2. Attendance
    let attendancePct = null;
    if (monthly && monthly.working_days > 0) {
      const leaves = Number(monthly.leaves_taken) || 0;
      attendancePct = Math.max(
        0,
        ((Number(monthly.working_days) - leaves) / Number(monthly.working_days)) * 100
      );
    }
    const attRating = rateHigherBetter(attendancePct, 98, 95, 90, 85);

    // 3. Audit (ATA) Accuracy
    const totalAudits = audits.reduce((s, r) => s + (Number(r.audits_performed) || 0), 0);
    const totalErrors = audits.reduce((s, r) => s + (Number(r.errors_marked) || 0), 0);
    const ataAcc =
      totalAudits > 0 ? ((totalAudits - totalErrors) / totalAudits) * 100 : null;
    const ataRating = rateHigherBetter(ataAcc, 98, 95, 90, 85);

    // 4. PKT Accuracy
    const pktPct =
      monthly && monthly.pkt_score_pct != null ? Number(monthly.pkt_score_pct) : null;
    const pktRating = rateHigherBetter(pktPct, 95, 90, 85, 75);

    // 5. MCS Past Due %
    const mcsVals = dailyInputs
      .filter((d) => d.mcs_past_due_pct != null)
      .map((d) => Number(d.mcs_past_due_pct));
    const mcsAvg = mcsVals.length
      ? mcsVals.reduce((s, v) => s + v, 0) / mcsVals.length
      : null;
    const mcsRating = rateLowerBetter(mcsAvg, 1, 3, 5, 10);

    // 6. JIRA Out of TAT
    const jiraVals = dailyInputs.filter((d) => d.jira_out_of_tat_count != null);
    const jiraSum = jiraVals.length
      ? jiraVals.reduce((s, d) => s + (Number(d.jira_out_of_tat_count) || 0), 0)
      : null;
    const jiraRating = rateLowerBetter(jiraSum, 0, 1, 3, 5);

    // 7. Continuous Improvement
    const ideasCount =
      monthly && monthly.ideas_submitted != null ? Number(monthly.ideas_submitted) : null;
    const ideasRating = rateHigherBetter(ideasCount, 3, 2, 1, 1);

    const dfCount =
      monthly && monthly.df_practices_count != null
        ? Number(monthly.df_practices_count)
        : null;
    const dfRating = rateHigherBetter(dfCount, 3, 2, 1, 1);

    // 8. Reverse Metrics
    const escCount = monthly ? Number(monthly.client_escalations) || 0 : 0;
    const escRating = escCount === 0 ? 5 : escCount === 1 ? 2 : 1;
    const escDeduction = escCount === 0 ? 0 : -Number((escCount * 0.3).toFixed(2));

    const hasWarning = Boolean(monthly && monthly.warning_letter);
    const warnRating = hasWarning ? 1 : 5;
    const warnDeduction = hasWarning ? -0.75 : 0;

    const hasNoShow = Boolean(monthly && monthly.no_call_no_show);
    const noShowRating = hasNoShow ? 1 : 5;
    const noShowDeduction = hasNoShow ? -0.75 : 0;

    const metrics = [
      makeMetric({
        category: "Productivity",
        metric_key: "utilization",
        metric_label: "Daily Utilization %",
        weightage_pct: 30,
        rating_type: "monthly",
        achieved: avgUtil != null ? Number(avgUtil.toFixed(2)) : null,
        rating: utilRating,
        explanation:
          avgUtil != null
            ? `Averaged across ${loggedDays} logged day(s). Target >= 100% for 5/5.`
            : "No time entries logged for this month yet.",
        source: "Time Log",
      }),
      makeMetric({
        category: "Productivity",
        metric_key: "attendance",
        metric_label: "Attendance %",
        weightage_pct: 10,
        rating_type: "monthly",
        achieved: attendancePct != null ? Number(attendancePct.toFixed(2)) : null,
        rating: attRating,
        explanation:
          attendancePct != null
            ? `${monthly.working_days - (monthly.leaves_taken || 0)} of ${monthly.working_days} working days attended.`
            : "Enter working days and leaves in Monthly Inputs.",
        source: "Monthly Input",
      }),
      makeMetric({
        category: "Accuracy & TAT",
        metric_key: "ata_accuracy",
        metric_label: "Audit Quality (ATA %)",
        weightage_pct: 20,
        rating_type: "monthly",
        achieved: ataAcc != null ? Number(ataAcc.toFixed(2)) : null,
        rating: ataRating,
        explanation:
          ataAcc != null
            ? `${totalAudits - totalErrors} error-free out of ${totalAudits} audited claims.`
            : "No audit records logged for this month.",
        source: "Audit Tracker",
      }),
      makeMetric({
        category: "Accuracy & TAT",
        metric_key: "pkt_accuracy",
        metric_label: "PKT Score %",
        weightage_pct: 10,
        rating_type: "monthly",
        achieved: pktPct != null ? Number(pktPct.toFixed(2)) : null,
        rating: pktRating,
        explanation:
          pktPct != null
            ? "Process Knowledge Test score recorded for this month."
            : "Enter PKT score % in Monthly Inputs.",
        source: "Monthly Input",
      }),
      makeMetric({
        category: "Accuracy & TAT",
        metric_key: "mcs_past_due",
        metric_label: "MCS Past Due %",
        weightage_pct: 10,
        rating_type: "daily_avg",
        achieved: mcsAvg != null ? Number(mcsAvg.toFixed(2)) : null,
        rating: mcsRating,
        explanation:
          mcsAvg != null
            ? `Mean across ${mcsVals.length} daily manager update(s). Lower is better (<=1% = 5/5).`
            : "Log daily MCS past due % under Today's Update.",
        source: "Daily Input",
      }),
      makeMetric({
        category: "Accuracy & TAT",
        metric_key: "jira_out_of_tat",
        metric_label: "JIRA Out of TAT",
        weightage_pct: 10,
        rating_type: "monthly",
        achieved: jiraSum,
        rating: jiraRating,
        explanation:
          jiraSum != null
            ? `Total out-of-TAT JIRAs across ${jiraVals.length} daily update(s). 0 = 5/5.`
            : "Log daily JIRA out-of-TAT counts under Today's Update.",
        source: "Daily Input",
      }),
      makeMetric({
        category: "Continuous Improvement",
        metric_key: "ideas_submitted",
        metric_label: "Approved Ideas Submitted",
        weightage_pct: 5,
        rating_type: "monthly",
        achieved: ideasCount,
        rating: ideasRating,
        explanation:
          ideasCount != null
            ? `${ideasCount} idea(s) recorded.${monthly?.ideas_notes ? ` Notes: ${monthly.ideas_notes}` : ""}`
            : "Enter ideas submitted in Monthly Inputs.",
        source: "Monthly Input",
      }),
      makeMetric({
        category: "Continuous Improvement",
        metric_key: "df_practices",
        metric_label: "D&F Practices Supported",
        weightage_pct: 5,
        rating_type: "monthly",
        achieved: dfCount,
        rating: dfRating,
        explanation:
          dfCount != null
            ? `${dfCount} D&F practice(s) logged this month.`
            : "Enter D&F practices count in Monthly Inputs.",
        source: "Monthly Input",
      }),
      makeMetric({
        category: "Reverse Metric",
        metric_key: "client_escalations",
        metric_label: "Client Escalations",
        weightage_pct: -10,
        rating_type: "per_month",
        achieved: escCount,
        rating: escRating,
        weightedOverride: escDeduction,
        explanation:
          escCount === 0
            ? "Zero client escalations recorded."
            : `${escCount} escalation(s) deducted from total score.`,
        source: "Monthly Input",
      }),
      makeMetric({
        category: "Reverse Metric",
        metric_key: "warning_letter",
        metric_label: "Warning Letter Issued",
        weightage_pct: -15,
        rating_type: "per_month",
        achieved: hasWarning ? "Yes" : "No",
        rating: warnRating,
        weightedOverride: warnDeduction,
        explanation: hasWarning
          ? "Warning letter flag active (-0.75 deduction)."
          : "No warning letters issued.",
        source: "Monthly Input",
      }),
      makeMetric({
        category: "Reverse Metric",
        metric_key: "no_call_no_show",
        metric_label: "No-Call No-Show",
        weightage_pct: -15,
        rating_type: "per_month",
        achieved: hasNoShow ? "Yes" : "No",
        rating: noShowRating,
        weightedOverride: noShowDeduction,
        explanation: hasNoShow
          ? "No-call no-show flag active (-0.75 deduction)."
          : "Zero no-call no-show incidents.",
        source: "Monthly Input",
      }),
    ];

    const scoredPositive = metrics.filter(
      (m) => m.weightage_pct > 0 && m.rating > 0 && m.weighted_score != null
    );
    const activeWeight = scoredPositive.reduce((s, m) => s + m.weightage_pct, 0);
    const positiveWeightedSum = scoredPositive.reduce(
      (s, m) => s + m.weighted_score,
      0
    );
    const reverseDeductions = metrics
      .filter((m) => m.weightage_pct < 0 && m.weighted_score != null)
      .reduce((s, m) => s + m.weighted_score, 0);

    const normalizedPositive =
      activeWeight > 0 ? (positiveWeightedSum / (activeWeight / 100)) : 0;
    const currentScore = Math.max(
      0,
      Math.min(5, Number((normalizedPositive + reverseDeductions).toFixed(2)))
    );
    const currentRating = currentScore > 0 ? Math.max(1, Math.min(5, Math.round(currentScore))) : 0;

    let projection = null;
    if (isCurrentMonth && currentScore > 0) {
      const paceFactor = daysElapsed > 0 ? Math.min(1.05, 1 + (daysTotal - daysElapsed) * 0.002) : 1;
      const projScore = Math.max(
        0,
        Math.min(5, Number((currentScore * paceFactor).toFixed(2)))
      );
      const projRating = Math.max(1, Math.min(5, Math.round(projScore)));
      projection = {
        score: projScore,
        rating: projRating,
        rating_label: ratingLabel(projScore),
      };
    }

    const totals = {
      score: currentScore,
      rating: currentRating,
      rating_label: ratingLabel(currentScore),
    };

    const period = {
      days_elapsed: daysElapsed,
      days_total: daysTotal,
      is_current_month: isCurrentMonth,
    };

    return sendJson(res, 200, {
      employee: emp,
      period,
      totals,
      projection,
      metrics,
      ai_payload: {
        employee_name: emp.name,
        year,
        month,
        period,
        totals,
        projection,
        metrics: metrics.map((m) => ({
          category: m.category,
          metric_label: m.metric_label,
          weightage_pct: m.weightage_pct,
          achieved: m.achieved,
          rating: m.rating,
          weighted_score: m.weighted_score,
        })),
      },
    });
  } catch (err) {
    return sendJson(res, 500, { error: err.message || "Failed to compute goals." });
  }
};

