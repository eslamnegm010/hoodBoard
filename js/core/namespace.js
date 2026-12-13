/* ===== HoodBoard Core Namespace ===== */
'use strict';

window.HB = {
  FABRIC_PROPS: [
    "hbId", "hbType", "hbLabel", "hbHidden", "hbPinNumber",
    "hbRedactStyle", "hbBackdrop", "hbArrowHead", "hbCreatedAt",
    "hbStampType", "hbFillMode", "hbStrokeStyle",
    "selectable", "evented", "strokeDashArray"
  ],
  state: {
    lang: "ar",
    theme: "dark",
    viewMode: "focus",
    zenMode: false,
    filmstripOpen: true,
    inspectorOpen: true,
    slides: [],
    activeSlideIndex: 0,
    activeTool: "select",
    toolOptions: {
      color: "#D4AF37",
      strokeWidth: 4,
      opacity: 1,
      fillEnabled: false,
      fillMode: "none",
      strokeStyle: "solid",
      redactStyle: "blur",
      fontFamily: "Cairo",
      fontSize: 28,
      fontBold: false,
      fontItalic: false,
      fontUnderline: false,
      textAlign: "right",
      textBackdrop: true,
      activeShape: "rect",
      activeStamp: "check",
      activePresetIndex: 0,
      penPresets: [
        { tool: "pen", color: "#D4AF37", strokeWidth: 4, opacity: 1, strokeStyle: "solid" },
        { tool: "marker", color: "#3B82F6", strokeWidth: 10, opacity: 0.92, strokeStyle: "solid" },
        { tool: "highlighter", color: "#F59E0B", strokeWidth: 16, opacity: 0.35, strokeStyle: "solid" }
      ],
      recentColors: []
    },
    zoom: 1,
    pan: { x: 0, y: 0 },
    spotlight: {
      active: false,
      shape: "rect",
      x: 0.25, y: 0.25,
      w: 0.5, h: 0.5
    },
    replay: {
      playing: false,
      speed: 1,
      currentStep: 0
    },
    saveStatus: "saved",
    activeProjectId: null,
    activeProjectName: "",
    activeProjectIsUntitled: true
  },
  i18n: {},
  storage: {},
  history: {},
  canvas: {},
  timeline: {},
  slides: {},
  projects: {},
  exporter: {},
  ui: {},
  bus: {
    _listeners: {},
    on(evt, fn) { (this._listeners[evt] = this._listeners[evt] || []).push(fn); },
    off(evt, fn) { if (!this._listeners[evt]) return; this._listeners[evt] = this._listeners[evt].filter(f => f !== fn); },
    emit(evt, payload) { (this._listeners[evt] || []).forEach(fn => { try { fn(payload); } catch(e) { console.error("[HB.bus]", evt, e); } }); }
  }
};
