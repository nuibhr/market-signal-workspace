'use client';

import { useEffect } from 'react';

const limitZoom = value => Math.max(0.4, Math.min(1.6, value));

function fingers(touches) {
  const [first, second] = touches;
  return {
    x: (first.clientX + second.clientX) / 2,
    y: (first.clientY + second.clientY) / 2,
    distance: Math.max(1, Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)),
  };
}

export default function useMapGestures({ viewportRef, worldCanvasRef, clampCamera, setCam, setZoom, dragRef, setDraggingCam }) {
  useEffect(() => {
    const viewport = viewportRef.current;
    const world = worldCanvasRef.current;
    let pinch;
    let wheelView;
    let timer;
    let frame;
    let pending;
    let suppressTouchClick = false;

    function visibleCamera() {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(world).transform);
      return { zoom: matrix.a, x: matrix.e, y: matrix.f };
    }

    function update(start, from, to, zoom) {
      const rect = viewport.getBoundingClientRect();
      const ratio = zoom / start.zoom;
      const camera = clampCamera(to.x - rect.left - (from.x - rect.left - start.x) * ratio,
        to.y - rect.top - (from.y - rect.top - start.y) * ratio, zoom);
      pending = { zoom, ...camera };
      world.dataset.zooming = '';
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        setCam({ x: pending.x, y: pending.y });
        setZoom(pending.zoom);
      });
      return pending;
    }

    function wheel(event) {
      if (!event.deltaY) return;
      event.preventDefault();
      const start = wheelView || visibleCamera();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
      const zoom = limitZoom(start.zoom * Math.exp(-event.deltaY * unit * 0.002));
      const anchor = { x: event.clientX, y: event.clientY };
      wheelView = update(start, anchor, anchor, zoom);
      clearTimeout(timer);
      timer = setTimeout(() => { wheelView = null; delete world.dataset.zooming; }, 150);
    }

    function touchStart(event) {
      if (event.touches.length === 1) suppressTouchClick = false;
      if (event.touches.length !== 2) return;
      event.preventDefault();
      clearTimeout(timer);
      wheelView = null;
      dragRef.current = null;
      setDraggingCam(false);
      suppressTouchClick = true;
      pinch = { camera: visibleCamera(), start: fingers(event.touches) };
    }

    function touchMove(event) {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const to = fingers(event.touches);
      update(pinch.camera, pinch.start, to, limitZoom(pinch.camera.zoom * to.distance / pinch.start.distance));
    }

    function touchEnd(event) {
      if (pinch && event.touches.length < 2) {
        pinch = null;
        delete world.dataset.zooming;
      }
    }

    function blockPinchClick(event) {
      if (suppressTouchClick && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
    function resetClick(event) {
      if (event.pointerType !== 'touch') suppressTouchClick = false;
    }
    function keyZoom(event) {
      if (!['+', '=', '-'].includes(event.key) || event.ctrlKey || event.metaKey || event.target !== viewport) return;
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      const start = visibleCamera();
      update(start, center, center, limitZoom(start.zoom * (event.key === '-' ? 1 / 1.2 : 1.2)));
      clearTimeout(timer);
      timer = setTimeout(() => { wheelView = null; delete world.dataset.zooming; }, 150);
    }
    const listeners = [
      ['wheel', wheel, { passive: false }], ['touchstart', touchStart, { passive: false }],
      ['touchmove', touchMove, { passive: false }], ['touchend', touchEnd], ['touchcancel', touchEnd],
      ['click', blockPinchClick, true], ['pointerdown', resetClick, true], ['keydown', keyZoom],
    ];
    for (const [event, handler, options] of listeners) viewport.addEventListener(event, handler, options);
    return () => {
      for (const [event, handler, options] of listeners) viewport.removeEventListener(event, handler, options);
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      delete world.dataset.zooming;
    };
  }, [viewportRef, worldCanvasRef, clampCamera, setCam, setZoom, dragRef, setDraggingCam]);
}
