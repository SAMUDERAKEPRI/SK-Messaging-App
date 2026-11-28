/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "162ec437f8ce82268a005b5b0957d33f"
  }, {
    "url": "pwa-512x512.png",
    "revision": "27f4aaf44d4633ff74bd12c3a460fb70"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a851780c5162a1b96c640249b506b962"
  }, {
    "url": "index.html",
    "revision": "bd7ee9766a989a4834da8dd0b4ff8f3f"
  }, {
    "url": "icon.svg",
    "revision": "c22f36e7ec105c43c48e296441a053a9"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b63495c1506b44db61d9fe8d934a0356"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/web-BLH11X0k.js",
    "revision": null
  }, {
    "url": "assets/index-b7N_8ujl.css",
    "revision": null
  }, {
    "url": "assets/index-DKcfrP5G.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "b63495c1506b44db61d9fe8d934a0356"
  }, {
    "url": "icon.svg",
    "revision": "c22f36e7ec105c43c48e296441a053a9"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a851780c5162a1b96c640249b506b962"
  }, {
    "url": "pwa-512x512.png",
    "revision": "27f4aaf44d4633ff74bd12c3a460fb70"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "162ec437f8ce82268a005b5b0957d33f"
  }, {
    "url": "manifest.webmanifest",
    "revision": "04f0444e776ab1378071fece091ce1af"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/v1\//, /^\/health$/]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
