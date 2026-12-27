// Initialize proven Canvas, Analyzer, Palette, PDF, Samples & Templates engine
// in strict dependency order and expose clean ES module exports.
import './palette.js';
import './analyzer.js';
import './pdf.js';
import './samples.js';
import './templates.js';
import './renderer.js';

export const Palette = window.StagePalette;
export const Analyzer = window.StageAnalyzer;
export const PDF = window.StagePDF;
export const Samples = window.StageSamples;
export const Templates = window.StageTemplates;
export const Renderer = window.StageRenderer;
