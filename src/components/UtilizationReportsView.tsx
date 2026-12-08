import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  BarChart3,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
  Building2,
  Info,
  Calendar,
  Download,
  Search,
} from 'lucide-react';
import {
  ChartTone,
  GlassyBadge,
  GlassyLegend,
  GlassyLineChart,
  GlassyMetric,
  GlassyPanel,
  GlassyRingChart,
  GlassyStackChart,
  saveGlassyCsv,
} from './ui/glassy-dashboard';

export const UtilizationReportsView: React.FC = () => {
  const { institutionBookings, handledFacilities, lockedFacilities, currentInstitution, addToast } = useApp();
  const [facilityFilter, setFacilityFilter] = useState('');

  // Dynamic calculations from actual records
  const totalRequests = institutionBookings.length;
  const pendingRequests = institutionBookings.filter((b) => b.status === 'pending').length;
  const approvedReservations = institutionBookings.filter((b) => b.status === 'approved').length;
  const rejectedRequests = institutionBookings.filter((b) => b.status === 'rejected').length;

  const approvalRate = totalRequests > 0 ? (approvedReservations / totalRequests) * 100 : 0;

  // Breakdown by facility
  const facilityStats = useMemo(() => {
    return handledFacilities
      .map((fac) => {
        const bookingsForFac = institutionBookings.filter((b) => b.facilityId === fac.id);
        const approved = bookingsForFac.filter((b) => b.status === 'approved').length;
        const pending = bookingsForFac.filter((b) => b.status === 'pending').length;
        const rejected = bookingsForFac.filter((b) => b.status === 'rejected').length;
        const totalAttendees = bookingsForFac.reduce((sum, b) => sum + (b.attendees || 0), 0);

        return {
          id: fac.id,
          name: fac.name,
          type: fac.type,
          capacity: fac.capacity,
          totalRequests: bookingsForFac.length,
          approved,
          pending,
          rejected,
          totalAttendees,
        };
      })
      .sort((a, b) => b.totalRequests - a.totalRequests);
  }, [handledFacilities, institutionBookings]);

  // Breakdown by date (upcoming activity)
  const dateStats = useMemo(() => {
    const map = new Map<string, { total: number; approved: number; pending: number; rejected: number }>();
    for (const b of institutionBookings) {
      const cur = map.get(b.date) || { total: 0, approved: 0, pending: 0, rejected: 0 };
      cur.total += 1;
      if (b.status === 'approved') cur.approved += 1;
      else if (b.status === 'pending') cur.pending += 1;
      else if (b.status === 'rejected') cur.rejected += 1;
      map.set(b.date, cur);
    }

    return Array.from(map.entries())
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [institutionBookings]);

  // Venue type distribution for ring chart
  const typeDistribution = useMemo(() => {
    const typeCounts = new Map<string, number>();
    for (const fac of handledFacilities) {
      typeCounts.set(fac.type, (typeCounts.get(fac.type) || 0) + 1);
    }
    const tones: ChartTone[] = ['teal', 'ink', 'coral', 'ochre'];
    const entries = Array.from(typeCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([label, value], idx) => ({
        label,
        value,
        tone: tones[idx % tones.length],
      }));
    if (entries.length === 0) {
      return [{ label: 'Venues', value: 1, tone: 'ink' as ChartTone }];
    }
    return entries;
  }, [handledFacilities]);

  const topFacilityBars = useMemo(() => {
    const slice = facilityStats.slice(0, 7);
    if (slice.length === 0) {
      return [{ label: 'No data', lower: 0, upper: 0 }];
    }
    return slice.map((f) => ({
      label: f.name.length > 12 ? `${f.name.slice(0, 11)}…` : f.name,
      lower: f.approved,
      upper: f.pending,
    }));
  }, [facilityStats]);

  const timelineSeries = useMemo(() => {
    const slice = dateStats.slice(-7);
    if (slice.length === 0) {
      return {
        labels: ['No dates'],
        approved: [0],
        total: [0],
      };
    }
    if (slice.length === 1) {
      return {
        labels: [slice[0].date.slice(5), slice[0].date.slice(5)],
        approved: [slice[0].approved, slice[0].approved],
        total: [slice[0].total, slice[0].total],
      };
    }
    return {
      labels: slice.map((d) => d.date.slice(5)),
      approved: slice.map((d) => d.approved),
      total: slice.map((d) => d.total),
    };
  }, [dateStats]);

  const filteredFacilityRows = useMemo(() => {
    const q = facilityFilter.trim().toLowerCase();
    if (!q) return facilityStats;
    return facilityStats.filter(
      (f) => f.name.toLowerCase().includes(q) || f.type.toLowerCase().includes(q)
    );
  }, [facilityStats, facilityFilter]);

  const handleExportReport = () => {
    saveGlassyCsv(`smartspace-${currentInstitution.shortName.toLowerCase()}-utilization.csv`, [
      ['Facility', 'Type', 'Capacity', 'Total Requests', 'Approved', 'Pending', 'Rejected', 'Total Attendees'],
      ...facilityStats.map((f) => [
        f.name,
        f.type,
        f.capacity,
        f.totalRequests,
        f.approved,
        f.pending,
        f.rejected,
        f.totalAttendees,
      ]),
    ]);
    addToast(
      'success',
      'Report Exported',
      `Downloaded utilization CSV across ${facilityStats.length} ${currentInstitution.shortName} venue(s).`
    );
  };

  return (
    <div className="gd-analytics">
      {/* Top KPI Matrix */}
      <div className="gd-metric-grid">
        <GlassyMetric
          title="Total requests"
          icon={<BarChart3 />}
          value={totalRequests}
          detail="logged submissions"
        />
        <GlassyMetric
          title="Pending review"
          icon={<Clock />}
          value={pendingRequests}
          detail="awaiting clearance"
          tone={pendingRequests > 0 ? 'coral' : undefined}
        />
        <GlassyMetric
          title="Approved permits"
          icon={<CheckCircle2 />}
          value={approvedReservations}
          detail={`${rejectedRequests} rejected`}
          tone="teal"
        />
        <GlassyMetric
          title="Approval rate"
          icon={<TrendingUp />}
          value={approvalRate}
          format="percent"
          detail="of total requests"
        />
      </div>

      {/* Primary Charts Row */}
      <div className="gd-analytics-grid">
        <GlassyPanel
          title="Reservation volume over scheduled dates"
          subtitle={`Total vs approved requests in ${currentInstitution.shortName}`}
          action={
            <div className="flex flex-wrap items-center gap-3">
              <GlassyLegend
                entries={[
                  { label: 'Approved', tone: 'coral' },
                  { label: 'Total Requests', tone: 'ink' },
                ]}
              />
              <button
                type="button"
                className="gd-secondary"
                onClick={handleExportReport}
              >
                <Download aria-hidden="true" />
                Export CSV
              </button>
            </div>
          }
        >
          <GlassyLineChart
            labels={timelineSeries.labels}
            primary={timelineSeries.approved}
            secondary={timelineSeries.total}
            primaryLabel="Approved"
            secondaryLabel="Total"
            ariaLabel="Reservation submissions and approvals by date"
          />
        </GlassyPanel>

        <GlassyPanel
          title="Handled venue inventory mix"
          subtitle={`${handledFacilities.length} handled${lockedFacilities.length > 0 ? ` · ${lockedFacilities.length} locked` : ''}`}
        >
          <GlassyRingChart
            totalValue={handledFacilities.length}
            totalLabel="Spaces"
            segments={typeDistribution}
            ariaLabel="Facility distribution by venue type"
          />
        </GlassyPanel>
      </div>

      {/* Secondary Row: Top Facilities Stacked Chart & Upcoming Dates */}
      <div className="gd-analytics-grid">
        <GlassyPanel
          title="Facility demand & clearance breakdown"
          subtitle={`Requests per venue in ${currentInstitution.name}`}
          action={
            <label className="gd-search">
              <Search aria-hidden="true" />
              <input
                type="search"
                aria-label="Filter facility utilization table"
                placeholder="Filter venues"
                value={facilityFilter}
                onChange={(e) => setFacilityFilter(e.target.value)}
              />
            </label>
          }
        >
          <GlassyStackChart
            title="Approved and pending requests per facility"
            labels={['Approved', 'Pending']}
            tones={['teal', 'ochre']}
            items={topFacilityBars}
          />

          <div className="gd-table-scroll mt-4">
            <table>
              <thead>
                <tr>
                  <th>Facility</th>
                  <th>Type</th>
                  <th>Requests</th>
                  <th>Approved</th>
                  <th>Pending</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredFacilityRows.map((f) => (
                  <tr key={f.id}>
                    <td>{f.name}</td>
                    <td>{f.type}</td>
                    <td>{f.totalRequests}</td>
                    <td>{f.approved}</td>
                    <td>{f.pending}</td>
                    <td>
                      <GlassyBadge
                        status={
                          f.pending > 0
                            ? `${f.pending} pending`
                            : f.approved > 0
                            ? 'Active'
                            : 'Idle'
                        }
                        tone={f.pending > 0 ? 'ochre' : f.approved > 0 ? 'teal' : 'ink'}
                      />
                    </td>
                  </tr>
                ))}
                {filteredFacilityRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="gd-empty">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>No matching facilities found.</span>
                        {facilityFilter.trim() && (
                          <button
                            type="button"
                            className="gd-secondary"
                            onClick={() => {
                              setFacilityFilter('');
                              addToast('info', 'Filter Cleared', 'Showing all campus facilities.');
                            }}
                          >
                            Reset Filter
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </GlassyPanel>

        <GlassyPanel
          title="Scheduled calendar dates"
          subtitle="Distribution across reserved dates"
          action={<Calendar className="w-4 h-4 opacity-70" aria-hidden="true" />}
        >
          <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {dateStats.map((item) => (
              <div
                key={item.date}
                className="p-3 rounded-xl border flex items-center justify-between gap-3 text-xs"
                style={{
                  borderColor: 'var(--gd-line)',
                  background: 'var(--gd-inner)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="gd-list-icon">
                    <Building2 aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <strong className="block truncate">{item.date}</strong>
                    <small className="block opacity-75">
                      {item.total} total request(s) · {item.rejected} rejected
                    </small>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.approved > 0 && (
                    <GlassyBadge status={`${item.approved} ok`} tone="teal" />
                  )}
                  {item.pending > 0 && (
                    <GlassyBadge status={`${item.pending} review`} tone="ochre" />
                  )}
                </div>
              </div>
            ))}

            {dateStats.length === 0 && (
              <p className="gd-empty text-center py-6">No scheduled dates recorded yet.</p>
            )}
          </div>
        </GlassyPanel>
      </div>

      {/* Honest Scientific & Business Evaluation Scope Guidelines */}
      <GlassyPanel
        title="Prototype Metric Definitions & Operational Scope"
        subtitle="Audit transparency and methodological boundaries"
        action={<Info className="w-4 h-4 opacity-75" aria-hidden="true" />}
      >
        <ul className="space-y-1.5 list-disc list-inside leading-relaxed text-xs opacity-90">
          <li>
            <strong>Proxy Metric Disclosure:</strong> Booking counts and permit logs represent reservation demand and scheduling attempts. They serve as a proxy for facility utilization and do not verify physical presence, actual door access, or sensor-measured room occupancy.
          </li>
          <li>
            <strong>No Unsubstantiated Claims:</strong> This prototype does not claim quantified administrative time savings, reduced scheduling friction, or eliminated scheduling conflicts prior to conducting and completing empirical validation tests with real university users.
          </li>
          <li>
            <strong>Demonstration Scope:</strong> All figures above are computed dynamically from live workspace records within the active session.
          </li>
        </ul>
      </GlassyPanel>
    </div>
  );
};
