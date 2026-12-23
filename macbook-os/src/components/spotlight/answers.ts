import { profile } from '../../data/portfolio';
import { calculate } from './calc';
import { SpotlightIcon } from './catalog';

/** Something Spotlight can answer on the spot, shown in large type as the Top Hit. */
export interface InlineAnswer {
  id: 'calculation' | 'time';
  /** The answer itself, set large. */
  headline: string;
  /** The line above it: the sum as typed, or what the time refers to. */
  detail: string;
  kindLabel: string;
  icon: SpotlightIcon;
  /** Shown greyed after the typed text in the search field. */
  fieldHint: string;
  /** Return copies this to the clipboard. */
  copyText?: string;
}

// Usman's clock. The profile only carries the label ("Pakistan · PKT (UTC+5)"), so the zone is named here.
const HOME_TIME_ZONE = 'Asia/Karachi';
const TIME_QUERY = /^(what('|’)?s the |what is the |current |local |usman('|’)?s )?time( (now|in pakistan|in karachi|for usman))?\??$/i;

function timeAnswer(): InlineAnswer | null {
  try {
    const now = new Date();
    const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: HOME_TIME_ZONE }).format(now);
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: HOME_TIME_ZONE }).format(now);
    return {
      id: 'time',
      headline: time,
      detail: `${profile.shortName}’s local time · ${day} · ${profile.location}`,
      kindLabel: 'Clock',
      icon: { type: 'tile', glyph: 'clock', tone: 'black' },
      fieldHint: ` — ${time} in Pakistan`,
    };
  } catch {
    return null;
  }
}

export function inlineAnswer(query: string): InlineAnswer | null {
  const calculation = calculate(query);
  if (calculation) {
    return {
      id: 'calculation',
      headline: calculation.result,
      detail: `${calculation.expression} =`,
      kindLabel: 'Calculator',
      icon: { type: 'tile', glyph: 'calculator', tone: 'orange' },
      fieldHint: ` = ${calculation.result}`,
      copyText: calculation.result.replace(/,/g, ''),
    };
  }
  if (TIME_QUERY.test(query.trim())) return timeAnswer();
  return null;
}
