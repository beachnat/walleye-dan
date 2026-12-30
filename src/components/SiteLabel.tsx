"use client";

import { useEffect, useState } from "react";

/** A stripe across the top of the test site, so nobody mistakes it for the demo or the live site. */
export function SiteLabel() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser */
    setShow(/(^|[-.])test([-.]|$)/.test(window.location.hostname));
  }, []);
  if (!show) return null;
  return <div className="bg-amber-400 px-3 py-1 text-center text-xs font-bold tracking-widest text-ink uppercase">Test site · real database · not for customers</div>;
}
