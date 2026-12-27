import ornate from './ornate/manifest.json'
import endfield from './endfield/manifest.json'
import cockpit from './cockpit/manifest.json'

// Only app-bundled packs are loaded here. External packages need a separate validation step.
export const BUILTIN_THEME_PACKS = [ornate, endfield, cockpit]
