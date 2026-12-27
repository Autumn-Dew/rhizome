const horizontal = document.querySelector('.axis-horizontal')
const vertical = document.querySelector('.axis-vertical')
const center = document.querySelector('.center')
const readout = document.querySelector('.readout')
const xLabel = document.querySelector('.offset-x')
const yLabel = document.querySelector('.offset-y')
const status = document.querySelector('.snap-status')

function offsetLabel(value, negative, positive) {
    if (value === 0) return '0 px'
    return `${value < 0 ? negative : positive} ${Math.abs(value)} px`
}

window.lyricsGuides.onPosition(({ offsetX, offsetY, snapX, snapY }) => {
    xLabel.textContent = offsetLabel(offsetX, '左', '右')
    yLabel.textContent = offsetLabel(offsetY, '上', '下')
    vertical.classList.toggle('will-snap', snapX)
    horizontal.classList.toggle('will-snap', snapY)
    center.classList.toggle('will-snap', snapX && snapY)
    status.hidden = !snapX && !snapY
    readout.hidden = false
})
