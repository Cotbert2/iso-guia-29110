import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import type { ChartData, ChartOptions } from 'chart.js';
import { ChartModule } from 'primeng/chart';
import { Panel } from 'primeng/panel';
import { TableModule } from 'primeng/table';
import type { Assessment, Compliance } from './application/portal';

const dateLabel = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'short',
  year: '2-digit',
});

const percentAxis = {
  min: 0,
  max: 100,
  ticks: { callback: (value: string | number) => `${value} %` },
};

@Component({
  selector: 'app-assessment-charts',
  imports: [ChartModule, DatePipe, DecimalPipe, Panel, TableModule],
  template: `
    <div class="assessment-charts">
      <section aria-labelledby="process-chart">
        <h3 id="process-chart">Cumplimiento por proceso</h3>
        @if (processData().labels?.length) {
          <p-chart
            type="bar"
            height="14rem"
            ariaLabel="Cumplimiento por proceso"
            [data]="processData()"
            [options]="processOptions"
          />
        } @else {
          <p>Esta evaluación no tiene procesos con ítems aplicables.</p>
        }
        @if (processRows().length) {
          <p-table [value]="processRows()" size="small">
            <ng-template #header>
              <tr>
                <th scope="col">Proceso</th>
                <th scope="col">Cumplimiento</th>
              </tr>
            </ng-template>
            <ng-template #body let-row>
              <tr>
                <td>{{ row.name }}</td>
                <td>
                  {{
                    row.percentage === null
                      ? 'Sin ítems aplicables'
                      : (row.percentage | number: '1.0-2') + ' %'
                  }}
                </td>
              </tr>
            </ng-template>
          </p-table>
        }
      </section>

      <section aria-labelledby="trend-chart">
        <h3 id="trend-chart">Evolución del cumplimiento</h3>
        @if (hasTrend()) {
          <p-chart
            type="line"
            height="14rem"
            ariaLabel="Evolución del cumplimiento"
            [data]="trendData()"
            [options]="trendOptions"
          />
          <p-panel header="Valores del historial" [toggleable]="true" [collapsed]="true">
            <p-table [value]="timeline()" size="small">
              <ng-template #header>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Cumplimiento</th>
                </tr>
              </ng-template>
              <ng-template #body let-row>
                <tr>
                  <td>{{ row.date | date: 'short' }}</td>
                  <td>
                    {{
                      row.percentage === null
                        ? 'Sin ítems aplicables'
                        : (row.percentage | number: '1.0-2') + ' %'
                    }}
                  </td>
                </tr>
              </ng-template>
            </p-table>
          </p-panel>
        } @else {
          <p>
            Se necesitan al menos dos evaluaciones con porcentaje de la misma organización y
            edición.
          </p>
        }
      </section>
    </div>
  `,
})
export class AssessmentCharts {
  readonly assessment = input.required<Assessment>();
  readonly history = input.required<Assessment[]>();
  readonly processes = input.required<Array<{ id: string; name: string }>>();
  readonly results = input.required<Record<string, Compliance>>();

  readonly processRows = computed(() =>
    this.processes().map(({ id, name }) => ({
      name,
      percentage: this.results()[id]?.percentage ?? null,
    })),
  );

  readonly processData = computed<ChartData<'bar'>>(() => {
    const rows = this.processRows().filter(({ percentage }) => percentage !== null);
    return {
      labels: rows.map(({ name }) => name),
      datasets: [
        {
          label: 'Cumplimiento (%)',
          data: rows.map(({ percentage }) => percentage),
          backgroundColor: '#08786d',
          borderRadius: 4,
          maxBarThickness: 26,
        },
      ],
    };
  });

  readonly timeline = computed(() => {
    const current = this.assessment();
    return this.history()
      .filter(
        ({ subject_id, standard_id }) =>
          subject_id === current.subject_id && standard_id === current.standard_id,
      )
      .map(({ assessed_at, compliance_percentage }) => ({
        date: new Date(assessed_at),
        percentage: compliance_percentage === null ? null : Number(compliance_percentage),
      }))
      .sort((left, right) => left.date.getTime() - right.date.getTime());
  });

  readonly hasTrend = computed(
    () => this.timeline().filter(({ percentage }) => percentage !== null).length >= 2,
  );

  readonly trendData = computed<ChartData<'line'>>(() => ({
    labels: this.timeline().map(({ date }, index) => `${index + 1} · ${dateLabel.format(date)}`),
    datasets: [
      {
        label: 'Cumplimiento (%)',
        data: this.timeline().map(({ percentage }) => percentage),
        borderColor: '#08786d',
        backgroundColor: '#08786d',
        pointRadius: 4,
        spanGaps: false,
      },
    ],
  }));

  readonly processOptions: ChartOptions<'bar'> = {
    indexAxis: 'y',
    animation: false,
    scales: { x: percentAxis },
    plugins: { legend: { display: false } },
  };

  readonly trendOptions: ChartOptions<'line'> = {
    animation: false,
    scales: { y: percentAxis, x: { ticks: { maxTicksLimit: 6 } } },
    plugins: { legend: { display: false } },
  };
}
