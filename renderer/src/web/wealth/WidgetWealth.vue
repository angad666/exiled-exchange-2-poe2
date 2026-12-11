<template>
  <widget
    :config="config"
    move-handles="tc"
    :inline-edit="false"
    :removable="false"
  >
    <div
      class="flex max-h-[80vh] w-[560px] flex-col gap-2 overflow-y-auto rounded bg-gray-900 p-3 text-gray-100"
    >
      <!-- header -->
      <div class="flex items-center gap-2">
        <i class="fas fa-coins text-yellow-500"></i>
        <div class="flex-1 truncate">
          <span class="font-bold">{{ t(":name") }}</span>
          <span class="ml-2 text-gray-400"
            >{{ league || "—" }} · {{ account || t(":no_account_short") }}</span
          >
        </div>
        <button
          v-if="!isRunning"
          class="btn"
          @click="snapshot()"
          :disabled="!account || !sessid"
        >
          <i class="fas fa-camera"></i> {{ t(":snapshot") }}
        </button>
        <button v-else class="btn" @click="cancel">
          <i class="fas fa-stop"></i> {{ t(":cancel") }}
        </button>
        <button
          class="btn"
          :class="{ 'bg-gray-600': view === 'settings' }"
          @click="view = view === 'settings' ? 'tabs' : 'settings'"
          :title="t(':settings')"
        >
          <i class="fas fa-gear"></i>
        </button>
      </div>

      <!-- status -->
      <div v-if="isRunning" class="rounded bg-gray-800 px-2 py-1 text-sm">
        <i class="fas fa-spinner fa-spin mr-1"></i>
        <template v-if="status.phase === 'prices'">{{
          t(":phase_prices")
        }}</template>
        <template v-else-if="!status.tabsTotal">{{
          t(":phase_tab_list")
        }}</template>
        <template v-else>{{
          t(":phase_tabs", [status.tabsDone, status.tabsTotal])
        }}</template>
      </div>
      <div v-if="status.error" class="rounded bg-red-900/60 px-2 py-1 text-sm">
        <i class="fas fa-triangle-exclamation mr-1"></i>
        {{ t(`:err_${status.error.code}`, [status.error.detail ?? ""]) }}
      </div>
      <div
        v-if="status.warning && !isRunning"
        class="rounded bg-yellow-900/50 px-2 py-1 text-sm"
      >
        <i class="fas fa-circle-info mr-1"></i>
        {{ t(`:warn_${status.warning}`) }}
      </div>
      <div
        v-if="(!account || !sessid) && view !== 'settings'"
        class="rounded bg-gray-800 px-2 py-1 text-sm"
      >
        {{ t(":setup") }}
        <button class="ml-1 underline" @click="view = 'settings'">
          {{ t(":open_settings") }}
        </button>
      </div>

      <!-- headline numbers -->
      <div class="grid grid-cols-4 gap-2">
        <div class="rounded bg-gray-800 p-2">
          <div class="text-xs text-gray-400">{{ t(":net_worth") }}</div>
          <div class="text-lg leading-tight">
            {{ latest ? fmtDiv(latest.total) : "—" }}
          </div>
          <div class="text-xs text-gray-400">
            {{ latest ? fmtEx(latest.total, latest.exPerDiv) : "" }}
          </div>
        </div>
        <div class="rounded bg-gray-800 p-2">
          <div class="text-xs text-gray-400">{{ t(":session_change") }}</div>
          <div class="text-lg leading-tight">
            {{ session ? fmtSigned(session.change) : "—" }}
          </div>
          <div class="text-xs text-gray-400">
            {{ session ? fmtDuration(session.hours) : t(":no_session") }}
          </div>
        </div>
        <div class="rounded bg-gray-800 p-2">
          <div class="text-xs text-gray-400">{{ t(":per_hour") }}</div>
          <div class="text-lg leading-tight">
            {{ session?.perHour != null ? fmtSigned(session.perHour) : "—" }}
          </div>
          <div class="text-xs text-gray-400">
            {{
              session?.perHour != null
                ? fmtEx(session.perHour, latest?.exPerDiv)
                : ""
            }}
          </div>
        </div>
        <div class="rounded bg-gray-800 p-2">
          <div class="text-xs text-gray-400">{{ t(":items") }}</div>
          <div class="text-lg leading-tight">
            {{ latest ? latest.items : "—" }}
          </div>
          <div class="text-xs text-gray-400">
            {{ latest ? t(":valued", [latest.valued]) : "" }}
          </div>
        </div>
      </div>

      <div class="flex gap-2">
        <button
          v-if="!session"
          class="btn"
          @click="startSession"
          :disabled="!account || !sessid || isRunning"
        >
          <i class="fas fa-play"></i> {{ t(":start_session") }}
        </button>
        <button v-else class="btn" @click="endSession">
          <i class="fas fa-flag-checkered"></i> {{ t(":end_session") }}
        </button>
        <div class="flex-1"></div>
        <button
          v-for="r in RANGES"
          :key="r"
          class="btn"
          :class="{ 'bg-gray-600': range === r }"
          @click="range = r"
        >
          {{ t(`:range_${r}`) }}
        </button>
      </div>

      <!-- history -->
      <div v-if="chartPoints.length" class="rounded bg-gray-800 p-2">
        <div class="mb-1 text-xs text-gray-400">{{ t(":chart_title") }}</div>
        <wealth-chart
          :points="chartPoints"
          :format-value="fmtDiv"
          :label="t(':chart_title')"
        />
      </div>
      <div v-else class="rounded bg-gray-800 p-2 text-sm text-gray-400">
        {{ t(":no_snapshots") }}
      </div>

      <!-- views -->
      <div class="flex gap-1 border-b border-gray-700">
        <button
          v-for="v in ['tabs', 'items'] as const"
          :key="v"
          class="px-3 py-1"
          :class="
            view === v
              ? 'border-b-2 border-blue-400 text-gray-100'
              : 'text-gray-400'
          "
          @click="view = v"
        >
          {{ t(`:view_${v}`) }}
        </button>
      </div>

      <table v-if="view === 'tabs'" class="w-full text-sm">
        <thead>
          <tr class="text-left text-xs text-gray-400">
            <th class="py-1 text-center font-normal">{{ t(":col_read") }}</th>
            <th class="py-1 font-normal">{{ t(":col_tab") }}</th>
            <th class="py-1 text-right font-normal">{{ t(":col_value") }}</th>
            <th class="py-1 pl-2 font-normal">{{ t(":col_share") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in tabRows"
            :key="row.tab"
            class="border-t border-gray-800"
            :class="{ 'text-gray-500': row.ignored }"
          >
            <td class="w-12 py-1 text-center">
              <input
                type="checkbox"
                :checked="!row.ignored"
                @change="toggleTab(row.tab)"
              />
            </td>
            <td class="max-w-[220px] truncate py-1">{{ row.tab }}</td>
            <td class="py-1 text-right">
              {{ row.ignored || row.value == null ? "—" : fmtDiv(row.value) }}
            </td>
            <td class="py-1 pl-2">
              <div class="h-2 w-28 rounded bg-gray-700">
                <div
                  class="h-2 rounded bg-blue-400"
                  :style="{ width: `${Math.round(row.share * 100)}%` }"
                ></div>
              </div>
            </td>
          </tr>
          <tr v-if="!tabRows.length">
            <td colspan="4" class="py-2 text-gray-400">
              {{ t(":no_tabs") }}
            </td>
          </tr>
        </tbody>
      </table>

      <table v-if="view === 'items'" class="w-full text-sm">
        <thead>
          <tr class="text-left text-xs text-gray-400">
            <th class="py-1 font-normal"></th>
            <th class="py-1 font-normal">{{ t(":col_item") }}</th>
            <th class="py-1 font-normal">{{ t(":col_tab") }}</th>
            <th class="py-1 text-right font-normal">{{ t(":col_value") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in itemRows"
            :key="row.item.id"
            class="border-t border-gray-800"
          >
            <td class="w-8 py-1">
              <img :src="row.item.icon" class="h-6 w-6 object-contain" />
            </td>
            <td
              class="max-w-[260px] truncate py-1"
              :title="displayName(row.item)"
            >
              <span v-if="row.item.stack > 1" class="text-gray-400"
                >{{ row.item.stack }}×
              </span>
              {{ displayName(row.item) }}
            </td>
            <td class="max-w-[100px] truncate py-1 text-gray-400">
              {{ row.item.tab }}
            </td>
            <td class="whitespace-nowrap py-1 text-right">
              {{ fmtDiv(row.value.div) }}
              <span
                class="ml-1 text-xs text-gray-500"
                :title="t(`:source_${row.value.source}`)"
                >{{ row.value.source === "listed" ? "N" : "" }}</span
              >
            </td>
          </tr>
          <tr v-if="!itemRows.length">
            <td colspan="4" class="py-2 text-gray-400">
              {{ t(":no_items") }}
            </td>
          </tr>
        </tbody>
      </table>

      <!-- settings -->
      <div v-if="view === 'settings'" class="flex flex-col gap-2 text-sm">
        <label class="flex items-center gap-2">
          <span class="w-44">{{ t(":account") }}</span>
          <input
            v-model.trim="config.accountName"
            class="flex-1 rounded bg-gray-700 px-2 py-1"
            :placeholder="globalAccount || 'Name#1234'"
          />
        </label>
        <label class="flex items-center gap-2">
          <span class="w-44">POESESSID</span>
          <input
            v-model.trim="config.poesessid"
            type="password"
            autocomplete="off"
            class="flex-1 rounded bg-gray-700 px-2 py-1 font-mono"
          />
        </label>
        <p class="text-xs text-gray-400">{{ t(":sessid_help") }}</p>
        <label class="flex items-center gap-2">
          <span class="w-44">{{ t(":auto_snapshot") }}</span>
          <select
            v-model.number="config.autoSnapshotMinutes"
            class="rounded bg-gray-700 px-2 py-1"
          >
            <option :value="0">{{ t(":auto_off") }}</option>
            <option v-for="m in [15, 30, 60, 120]" :key="m" :value="m">
              {{ t(":every_min", [m]) }}
            </option>
          </select>
        </label>
        <label class="flex items-center gap-2">
          <span class="w-44">{{ t(":min_value") }}</span>
          <input
            v-model.number="config.minItemValue"
            type="number"
            min="0"
            step="0.01"
            class="w-24 rounded bg-gray-700 px-2 py-1"
          />
          <span class="text-gray-400">div</span>
        </label>
        <label class="flex items-center gap-2">
          <input type="checkbox" v-model="config.useListedPrices" />
          <span>{{ t(":use_listed") }}</span>
        </label>
        <div class="flex items-center gap-2">
          <button class="btn" @click="onClear">
            <i class="fas fa-trash"></i>
            {{ confirmClear ? t(":clear_confirm") : t(":clear_history") }}
          </button>
        </div>
        <p class="text-xs text-gray-400">{{ t(":about") }}</p>
      </div>

      <p v-if="view !== 'settings'" class="text-xs text-gray-500">
        {{ t(":footer") }}
      </p>
    </div>
  </widget>
</template>

<script lang="ts">
import { computed, defineComponent, PropType, ref } from "vue";
import Widget from "@/web/overlay/Widget.vue";
import type { WidgetSpec } from "@/web/overlay/interfaces";
import { useI18nNs } from "@/web/i18n";
import { AppConfig } from "@/web/Config";
import { displayRounding } from "@/web/background/Prices";
import WealthChart from "./WealthChart.vue";
import { useWealth } from "./useWealth";
import { displayName } from "./value";
import { type WealthWidget, defaultWealthWidget } from "./widget";

const RANGES = ["1d", "7d", "all"] as const;
type Range = (typeof RANGES)[number];
const RANGE_MS: Record<Range, number> = {
  "1d": 86_400_000,
  "7d": 7 * 86_400_000,
  "all": Infinity,
};

export default defineComponent({
  widget: {
    type: "wealth",
    instances: "single",
    trNameKey: "wealth.name",
    initInstance: defaultWealthWidget,
  } satisfies WidgetSpec,
  components: { Widget, WealthChart },
  props: {
    config: {
      type: Object as PropType<WealthWidget>,
      required: true,
    },
  },
  setup(props) {
    const { t } = useI18nNs("wealth");
    const w = useWealth(props.config);

    const view = ref<"tabs" | "items" | "settings">("tabs");
    const range = ref<Range>("1d");
    const confirmClear = ref(false);

    const globalAccount = computed(() => AppConfig().accountName);

    const chartPoints = computed(() => {
      const from = Date.now() - RANGE_MS[range.value];
      return w.data.value.snapshots
        .filter((s) => s.t >= from)
        .map((s) => ({ t: s.t, v: s.total }));
    });

    // tab list from the last read; values from the last snapshot
    const tabRows = computed(() => {
      const byTab = w.latest.value?.byTab ?? {};
      const ignored = props.config.ignoredTabs;
      const counted = Object.entries(byTab)
        .filter(([tab]) => !ignored.includes(tab))
        .reduce((sum, [, v]) => sum + v, 0);
      return w.data.value.tabs
        .map((tab) => {
          const value = byTab[tab.n] as number | undefined;
          return {
            tab: tab.n,
            value,
            ignored: ignored.includes(tab.n),
            share:
              counted > 0 && value != null && !ignored.includes(tab.n)
                ? value / counted
                : 0,
          };
        })
        .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
    });

    const itemRows = computed(() =>
      w.valued.value
        .filter((v) => v.value.div >= props.config.minItemValue)
        .slice(0, 100),
    );

    function toggleTab(tab: string) {
      const list = props.config.ignoredTabs;
      const i = list.indexOf(tab);
      if (i === -1) list.push(tab);
      else list.splice(i, 1);
    }

    function onClear() {
      if (!confirmClear.value) {
        confirmClear.value = true;
        setTimeout(() => (confirmClear.value = false), 4000);
        return;
      }
      confirmClear.value = false;
      w.clearHistory();
    }

    function fmtDiv(v: number) {
      return `${displayRounding(v, false, true)} div`;
    }
    function fmtSigned(v: number) {
      return `${v >= 0 ? "+" : "−"}${fmtDiv(Math.abs(v))}`;
    }
    function fmtEx(v: number, exPerDiv?: number) {
      const rate = exPerDiv ?? w.exPerDiv();
      if (!rate) return "";
      return `≈ ${displayRounding(v * rate, false, true)} ex`;
    }
    function fmtDuration(hours: number) {
      const h = Math.floor(hours);
      const m = Math.round((hours - h) * 60);
      return h ? `${h}h ${m}m` : `${m}m`;
    }

    return {
      t,
      ...w,
      view,
      range,
      RANGES,
      chartPoints,
      tabRows,
      itemRows,
      globalAccount,
      confirmClear,
      toggleTab,
      onClear,
      fmtDiv,
      fmtSigned,
      fmtEx,
      fmtDuration,
      displayName,
    };
  },
});
</script>
