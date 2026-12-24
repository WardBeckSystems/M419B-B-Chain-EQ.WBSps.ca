/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The face of the M419B B-Chain equaliser (`B-Chain EQ`), three modules wide, beside the M419 Cinema Processor in the
 * CINEMA rack (user, 2026-12-13, with a picture of the M419's B-chain under the magnifier: the B-chain equaliser its own
 * module, its faders big enough to use without the magnifier). One M419B for each group of outputs of a 7.2.4 room:
 *
 *   FRONT      L R C LFE1 LFE2
 *   SURROUND   Lss Rss Lrs Rrs
 *   HEIGHTS    Ltf Rtf Ltr Rtr
 *
 *   keys       the group's outputs (one lit: the output the faders show; dim: not in the room's FORMAT), its screen
 *   faders     31, on the ISO (International Organization for Standardization) third-octave centres 20 hertz …
 *              20 kilohertz, ±12 decibels (the panel fader of the M402G, bigger)
 *   FLAT       the white key: the shown output's 31 faders to 0
 *
 * The DSP (Digital Signal Processing) is this repository's rust/ (wbs-bchain); the M419 (Cinema-Processor.WBSps.ca,
 * wbs-cinema) runs one per output and takes the gains in POST /api/cinema `{eq}`. This file only draws: a module
 * repository does not import another
 * (tools/modular-check.mjs), so the CINEMA rack in the shell (src/views/cinema-view.ts) hands it the state and turns
 * its faders.
 */

import { panelHtml, type Panel, type PanelItem, type PanelKnob, type Setting } from '../../src/modules/insert-rack';
import { dotName } from '../../src/views/xtm/lib/dot-name';
import './M419B.css';

/** The bands and their gain range. Why: rust/src/lib.rs `BANDS`, `EQ_DB`. */
export const BANDS = 31, GAIN_RANGE_DECIBELS = 12;
/** The 31 centres, hertz (rust: `THIRD_OCTAVES`). */
export const CENTRES = [20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000,
  2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000];

/** A group of outputs: one M419B. */
export interface BChainGroup { id: string; title: string; channels: readonly string[] }
/** The three groups of a 7.2.4 room. Why: thirteen outputs, three modules (racks of ten: the M419B rack is nine wide). */
export const GROUPS: readonly BChainGroup[] = [
  { id: 'front', title: 'FRONT', channels: ['L', 'R', 'C', 'LFE1', 'LFE2'] },
  { id: 'surround', title: 'SURROUND', channels: ['LSS', 'RSS', 'LRS', 'RRS'] },
  { id: 'heights', title: 'HEIGHTS', channels: ['LTF', 'RTF', 'LTR', 'RTR'] },
];

/** Three module widths, millimetres. */
const PANEL_WIDTH = 3 * 55.49;
/** The first and last fader's horizontal position, millimetres. */
const FIRST_FADER = 15, LAST_FADER = PANEL_WIDTH - 7;
/** The faders' travel and middle, millimetres: 1.7 × the M402G's travel, a wider cap (the point of the module); the whole column is the grip. */
const TRAVEL = 122, MIDDLE = 104;
/** Gives the name of a centre as on the panel: 31.5, 1k, 12.5k. */
const frequencyName = (frequency: number) => (frequency >= 1000 ? `${frequency / 1000}k` : String(frequency));

/** The fader of band `band` (0 … 30). Why: the panel draws it; the rack's drag turns it by the same range. */
export const fader = (band: number): PanelKnob => ({
  kind: 'knob', key: `g${band + 1}`, label: `${frequencyName(CENTRES[band]!)} Hz`, at: [FIRST_FADER + ((LAST_FADER - FIRST_FADER) * band) / (BANDS - 1), MIDDLE], d: 4.7, fader: TRAVEL,
  min: -GAIN_RANGE_DECIBELS, max: GAIN_RANGE_DECIBELS, step: 0.5, unit: 'dB', cap: 'white',
  ticks: band ? 1 : 9, scale: band ? [] : [[-12, '-12'], [-6, '-6'], [0, '0'], [6, '+6'], [12, '+12']],
});

/** The panel. Why: the faces are data (src/modules/insert-face.ts). */
const PANEL: Panel = {
  w: PANEL_WIDTH, top: 196, bottom: 8,
  items: [
    { kind: 'html', key: 'keys', at: [PANEL_WIDTH / 2, 182], w: PANEL_WIDTH - 12 },
    ...CENTRES.flatMap((frequency, band): PanelItem[] => [fader(band), { kind: 'text', at: [fader(band).at[0], band % 2 ? 33.5 : 37], s: frequencyName(frequency), size: 1.9 }]),
    { kind: 'text', at: [FIRST_FADER - 9, 30.5], s: 'Hz', size: 2.1 },
    { kind: 'push', key: 'flat', label: 'FLAT (the shown output\'s 31 faders to 0)', at: [PANEL_WIDTH / 2, 18], d: 8, colour: 'white' },
    { kind: 'text', at: [PANEL_WIDTH / 2 + 11, 18], s: 'FLAT', size: 2.4 },
  ],
};

/** What one M419B shows. */
export interface M419BView {
  /** The output the faders show (a name of the group; `sel`, the selected output, is set by the XTM (Ward-Beck XTM console) src/views/cinema-view.ts). */
  selected: string;
  /** Its 31 gains, decibels. */
  gains: readonly number[];
  /** The outputs the room's FORMAT plays. Why: the others' keys are dim. */
  played: (channel: string) => boolean;
  online: boolean;
}

/** Escapes text for HTML (HyperText Markup Language). */
const escapeHtml = (text: unknown): string => String(text ?? '').replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character]!));

/**
 * Gives the HTML of the M419B of group `group`: the module id is `M419B.<group>` (`data-ir-mod` of its faders and
 * FLAT, `data-bce-sel` on its output keys). Why: the CINEMA rack draws one for each group.
 */
export function cinemaChainModuleHtml(group: BChainGroup, view: M419BView, first = false): string {
  const id = `M419B.${group.id}`;
  const settings: Record<string, Setting> = Object.fromEntries(CENTRES.map((_, band) => [`g${band + 1}`, view.gains[band] ?? 0]));
  const keys = group.channels.map((channel) => `<button type="button" class="wbs-key bce-key${channel === view.selected ? ' active' : ''}${view.played(channel) ? '' : ' bce-off'}" data-bce-sel="${escapeHtml(channel)}" data-bce-mod="${id}" aria-pressed="${channel === view.selected}" title="${escapeHtml(`the faders show ${channel}'s B-chain${view.played(channel) ? '' : ' (not in the room\'s FORMAT)'}`)}">${escapeHtml(channel)}</button>`).join('');
  const html = { keys: `<div class="bce-head">${dotName(view.selected, 4, 'bce-scr', view.played(view.selected) ? 'green' : 'red')}<div class="bce-keys">${keys}</div></div>` };
  return `<div class="ir-slot bce-slot" data-rack-units="3" style="--rack-units:3"${first ? ' data-rack-break="rack"' : ''}>
    <section class="wbs-mod ir-mod bce-mod" data-bce="${group.id}" aria-label="M419B B-CHAIN EQ ${group.title}">
      <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>M419B</span></div>
      <div class="wbs-mod-grp ir-panel-grp${view.online ? '' : ' ir-idle'}">${panelHtml({ id }, PANEL, settings, html)}</div>
      <div class="wbs-mod-does">B-CHAIN EQ ${group.title}</div>
    </section></div>`;
}
