import type {CustomSeriesOption, CustomSeriesRenderItem, LineSeriesOption} from 'echarts';

import type {Theme} from '@sentry/scraps/theme';

import type {CartesianCoordSys} from 'sentry/components/charts/bands/bandShapes';
import {createLineSeries} from 'sentry/components/charts/series/lineSeries';
import {scaleTimeSeriesData} from 'sentry/utils/timeSeries/scaleTimeSeriesData';
import {
  segmentTimeSeriesByDisplayStyle,
  type TimeSeriesDisplayStyle,
} from 'sentry/utils/timeSeries/segmentTimeSeriesByDisplayStyle';
import {LOW_CONFIDENCE_OPACITY} from 'sentry/views/dashboards/widgets/timeSeriesWidget/settings';
import {lowConfidenceLineColor} from 'sentry/views/dashboards/widgets/timeSeriesWidget/visualTreatments/lowConfidenceLineColor';

import {
  ContinuousTimeSeries,
  DEFAULT_SEGMENT_BY,
  type ContinuousTimeSeriesPlottingOptions,
} from './continuousTimeSeries';
import {
  findLowConfidenceStretches,
  LINE_SERIES_Z,
  stretchVertices,
} from './lowConfidenceStretches';
import type {Plottable} from './plottable';
import {YAxisOffsets} from './yAxisOffsets';

type LinePlottingOptions = ContinuousTimeSeriesPlottingOptions & {
  /**
   * Draws the line's low confidence stretches thicker than the rest of it, and
   * in a shade of its color closer to the theme's text color
   */
  lowConfidenceStretches?: boolean;
  /**
   * The chart's theme. Low confidence stretches need it for their color
   */
  theme?: Theme;
};

export class Line extends ContinuousTimeSeries implements Plottable {
  toSeries(
    plottingOptions: LinePlottingOptions
  ): Array<LineSeriesOption | CustomSeriesOption> {
    const {config = {}} = this;
    const segmentBy = plottingOptions.segmentBy ?? DEFAULT_SEGMENT_BY;

    const color = plottingOptions.color ?? config.color ?? undefined;
    const {theme} = plottingOptions;
    const markStretches = plottingOptions.lowConfidenceStretches && color && theme;

    const commonOptions: LineSeriesOption = {
      name: this.name,
      color,
      animation: false,
      yAxisIndex: plottingOptions.yAxisPosition === 'left' ? 0 : 1,
      // Emphasis looks the same as normal, but it lifts the line over its low
      // confidence stretches, which then disappear on hover
      ...(markStretches && {emphasis: {disabled: true}}),
    };

    const segments = segmentTimeSeriesByDisplayStyle(this.timeSeries, {segmentBy});

    const plottableSeries: Array<LineSeriesOption | CustomSeriesOption> = segments.map(
      ([timeSeries, style]) =>
        createLineSeries({
          ...commonOptions,
          ...STYLE_OPTIONS[style],
          ...(markStretches && {
            lineStyle: {...STYLE_OPTIONS[style].lineStyle, width: LINE_WIDTH},
          }),
          data: scaleTimeSeriesData(timeSeries, plottingOptions.unit).values.map(item =>
            this.toDataPoint(item, segmentBy)
          ),
        })
    );

    if (markStretches) {
      plottableSeries.push(
        this.lowConfidenceStretchesSeries(
          plottingOptions,
          lowConfidenceLineColor(color, theme)
        )
      );
    }

    return plottableSeries;
  }

  /**
   * A custom series that draws each low confidence stretch of the line over it,
   * thicker and in `stretchColor`. Drawing the stretches separately keeps the
   * line itself a single line series, instead of splitting it into segments
   */
  private lowConfidenceStretchesSeries(
    {unit, yAxisPosition}: LinePlottingOptions,
    stretchColor: string
  ): CustomSeriesOption {
    const stretches = findLowConfidenceStretches(
      scaleTimeSeriesData(this.timeSeries, unit).values,
      this.lowConfidenceRanges,
      // Lines don't stack
      new YAxisOffsets()
    );

    const renderItem: CustomSeriesRenderItem = (params, api) => {
      const stretch = stretches[params.dataIndex];
      if (!stretch) {
        return null;
      }

      return {
        type: 'polyline',
        silent: true,
        // Over the line, which ECharts draws at `z2` 10
        z2: LOW_CONFIDENCE_STRETCH_Z2,
        shape: {
          points: stretchVertices(stretch, api, params.coordSys as CartesianCoordSys).map(
            ({x, top}) => [x, top]
          ),
        },
        style: {
          fill: 'none',
          stroke: stretchColor,
          lineWidth: LOW_CONFIDENCE_LINE_WIDTH,
          // Butt caps end the stretch exactly at its range, rather than past it
          lineCap: 'butt',
          lineJoin: 'round',
        },
      };
    };

    return {
      // The line's own name, so hiding the line from the legend hides its stretches
      name: this.name,
      type: 'custom',
      yAxisIndex: yAxisPosition === 'left' ? 0 : 1,
      data: stretches.map(({start, end}) => [start, end]),
      // Mapping only `x` keeps the timestamps out of the Y axis extent
      encode: {x: [0, 1]},
      renderItem,
      z: LINE_SERIES_Z,
      clip: true,
      silent: true,
      animation: false,
      legendHoverLink: false,
      tooltip: {show: false},
    };
  }
}

const STYLE_OPTIONS: Record<TimeSeriesDisplayStyle, Partial<LineSeriesOption>> = {
  normal: {},
  lowConfidence: {lineStyle: {opacity: LOW_CONFIDENCE_OPACITY}},
  incomplete: {lineStyle: {type: 'dotted'}, silent: true},
};

/**
 * A line's width when its low confidence stretches are marked. Thinner than
 * ECharts' default of 2, so the stretches stand out by their width
 */
const LINE_WIDTH = 1.5;

const LOW_CONFIDENCE_LINE_WIDTH = 2;

const LOW_CONFIDENCE_STRETCH_Z2 = 11;
