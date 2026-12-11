<template>
  <div class="relative select-none" @mouseleave="hover = null">
    <svg
      :viewBox="`0 0 ${W} ${H}`"
      class="block w-full"
      :style="{ height: `${H}px` }"
      @mousemove="onMove"
      role="img"
      :aria-label="label"
    >
      <!-- recessive grid with value labels -->
      <g v-for="tick in yTicks" :key="tick.v">
        <line
          :x1="PAD_L"
          :x2="W - PAD_R"
          :y1="tick.y"
          :y2="tick.y"
          class="stroke-gray-700"
          stroke-width="1"
        />
        <text
          :x="PAD_L - 6"
          :y="tick.y + 4"
          text-anchor="end"
          class="fill-gray-400"
          font-size="11"
        >
          {{ tick.label }}
        </text>
      </g>
      <text :x="PAD_L" :y="H - 4" class="fill-gray-400" font-size="11">
        {{ xLabels[0] }}
      </text>
      <text
        :x="W - PAD_R"
        :y="H - 4"
        text-anchor="end"
        class="fill-gray-400"
        font-size="11"
      >
        {{ xLabels[1] }}
      </text>

      <path
        v-if="path"
        :d="path"
        fill="none"
        stroke="#60a5fa"
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <circle
        v-if="points.length === 1"
        :cx="xy[0].x"
        :cy="xy[0].y"
        r="4"
        fill="#60a5fa"
      />

      <!-- crosshair -->
      <g v-if="hover != null">
        <line
          :x1="xy[hover].x"
          :x2="xy[hover].x"
          :y1="PAD_T"
          :y2="H - PAD_B"
          class="stroke-gray-500"
          stroke-width="1"
        />
        <circle
          :cx="xy[hover].x"
          :cy="xy[hover].y"
          r="4"
          fill="#60a5fa"
          class="stroke-gray-900"
          stroke-width="2"
        />
      </g>
    </svg>
    <div
      v-if="hover != null"
      class="pointer-events-none absolute top-0 rounded bg-gray-800 px-2 py-1 text-xs text-gray-100 shadow"
      :style="tooltipStyle"
    >
      <div class="text-gray-400">{{ formatTime(points[hover].t) }}</div>
      <div>{{ formatValue(points[hover].v) }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

const props = defineProps<{
  points: Array<{ t: number; v: number }>;
  formatValue: (v: number) => string;
  label: string;
}>();

const W = 520;
const H = 130;
const PAD_L = 48;
const PAD_R = 8;
const PAD_T = 8;
const PAD_B = 18;

const hover = ref<number | null>(null);

const extent = computed(() => {
  const ts = props.points.map((p) => p.t);
  const vs = props.points.map((p) => p.v);
  let vMin = Math.min(...vs);
  let vMax = Math.max(...vs);
  if (vMax - vMin < 1e-9) {
    vMin = vMin * 0.95;
    vMax = vMax * 1.05 || 1;
  }
  const pad = (vMax - vMin) * 0.08;
  return {
    tMin: Math.min(...ts),
    tMax: Math.max(...ts),
    vMin: Math.max(0, vMin - pad),
    vMax: vMax + pad,
  };
});

function sx(t: number) {
  const { tMin, tMax } = extent.value;
  if (tMax === tMin) return (PAD_L + W - PAD_R) / 2;
  return PAD_L + ((t - tMin) / (tMax - tMin)) * (W - PAD_L - PAD_R);
}
function sy(v: number) {
  const { vMin, vMax } = extent.value;
  return PAD_T + (1 - (v - vMin) / (vMax - vMin)) * (H - PAD_T - PAD_B);
}

const xy = computed(() =>
  props.points.map((p) => ({ x: sx(p.t), y: sy(p.v) })),
);

const path = computed(() =>
  xy.value.length > 1
    ? xy.value
        .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join("")
    : null,
);

const yTicks = computed(() => {
  const { vMin, vMax } = extent.value;
  return [0, 0.5, 1].map((f) => {
    const v = vMin + (vMax - vMin) * f;
    return { v, y: sy(v), label: props.formatValue(v) };
  });
});

const xLabels = computed(() => {
  if (!props.points.length) return ["", ""];
  const { tMin, tMax } = extent.value;
  return [formatTime(tMin), formatTime(tMax)];
});

function formatTime(t: number) {
  const d = new Date(t);
  const sameDay = new Date().toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function onMove(e: MouseEvent) {
  if (!props.points.length) return;
  const svg = e.currentTarget as SVGSVGElement;
  const rect = svg.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * W;
  let best = 0;
  for (let i = 1; i < xy.value.length; i++) {
    if (Math.abs(xy.value[i].x - x) < Math.abs(xy.value[best].x - x)) best = i;
  }
  hover.value = best;
}

const tooltipStyle = computed(() => {
  if (hover.value == null) return {};
  const pct = (xy.value[hover.value].x / W) * 100;
  return pct > 60 ? { right: `${100 - pct + 2}%` } : { left: `${pct + 2}%` };
});
</script>
