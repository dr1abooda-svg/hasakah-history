'use strict';

const historicalCanvas = document.getElementById('water-historic');
const recentCanvas = document.getElementById('water-recent');
const otherStreams = document.getElementById('water-other');
const { historical, recent } = window.archiveWaterMaps;

const mainRivers = new Map([
  ['Khabur River', 'khabur'],
  ['Jagh Jagh River', 'jaghjagh'],
  ['نهر الخابور', 'khabur'],
  ['نهر جقجق', 'jaghjagh']
]);

function drawWater(canvas, lines) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  const [west, south, east, north] = historical.bounds;
  const inset = 16;
  const x = (lon) => inset + (lon - west) * (width - inset * 2) / (east - west);
  const y = (lat) => inset + (north - lat) * (height - inset * 2) / (north - south);
  context.fillStyle = '#e5efea';
  context.fillRect(0, 0, width, height);
  context.strokeStyle = '#b1c5bf';
  context.lineWidth = 1;
  context.strokeRect(inset, inset, width - inset * 2, height - inset * 2);

  context.save();
  context.beginPath();
  context.rect(inset, inset, width - inset * 2, height - inset * 2);
  context.clip();
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const styles = [
    { kind: undefined, color: '#76918a', width: 2, dash: [] },
    { kind: 'khabur', color: '#136588', width: 6, dash: [] },
    { kind: 'jaghjagh', color: '#8b5016', width: 6, dash: [13, 7] }
  ];
  for (const style of styles) {
    context.strokeStyle = style.color;
    context.lineWidth = style.width;
    context.setLineDash(style.dash);
    for (const { name, parts } of lines) {
      if (mainRivers.get(name) !== style.kind) continue;
      if (style.kind === undefined && !otherStreams.checked) continue;
      for (const part of parts) {
        context.beginPath();
        for (const [index, [lon, lat]] of part.entries()) {
          if (index === 0) context.moveTo(x(lon), y(lat));
          else context.lineTo(x(lon), y(lat));
        }
        context.stroke();
      }
    }
  }
  context.restore();

  context.strokeStyle = '#23453e';
  context.fillStyle = '#23453e';
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(40, 102);
  context.lineTo(40, 57);
  context.lineTo(32, 68);
  context.moveTo(40, 57);
  context.lineTo(48, 68);
  context.stroke();
  context.font = '21px Tahoma';
  context.textAlign = 'center';
  context.fillText('شمال', 42, 44);
}

const recentLines = recent.map(({ properties, geometry }) => ({
  name: properties.name,
  parts: [geometry.coordinates]
}));
document.getElementById('water-other-control').hidden = false;
drawWater(recentCanvas, recentLines);
drawWater(historicalCanvas, historical.reaches);
otherStreams.addEventListener('change', () => drawWater(historicalCanvas, historical.reaches));
