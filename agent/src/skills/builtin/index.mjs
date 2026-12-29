// @ts-check
// Every built-in skill, in the order the model hears about them. One file each; see builtin.mjs for what a skill is.
import { skill as calendar } from './calendar.mjs';
import { skill as computerSettings } from './computersettings.mjs';
import { skill as fileWork } from './filework.mjs';
import { skill as flights } from './flights.mjs';
import { skill as health } from './health.mjs';
import { skill as makeFile } from './makefile.mjs';
import { skill as messages } from './messages.mjs';
import { skill as news } from './news.mjs';
import { skill as research } from './research.mjs';
import { skill as weather } from './weather.mjs';
import { skill as youtube } from './youtube.mjs';

/** @type {import('../builtin.mjs').Skill[]} */
export const SKILLS = [news, research, weather, calendar, messages, computerSettings, health, youtube, flights, fileWork, makeFile];
