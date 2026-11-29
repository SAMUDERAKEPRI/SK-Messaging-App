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
    "url": "og-image.png",
    "revision": "b87c8de1be888c28b99dfe337804c1d6"
  }, {
    "url": "index.html",
    "revision": "a8a1a0471a6cd0402a19fb5c23fdce14"
  }, {
    "url": "icon-512.png",
    "revision": "35f7fbfed751dc34a4125f085350cadb"
  }, {
    "url": "icon-192.png",
    "revision": "9ec9fb983481f536cf9605837cd685c3"
  }, {
    "url": "favicon.ico",
    "revision": "39f2d83c89a5ad5d74d08b1ca42285d4"
  }, {
    "url": "favicon-32x32.png",
    "revision": "29231980b4987f5caa8e74eb3fe4fcfd"
  }, {
    "url": "favicon-16x16.png",
    "revision": "16b4e01aafaa2a6089019ee34fd56eab"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "2543dfb9e0e7d9bae282db52e5faaf5e"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/web-DwBMY3rg.js",
    "revision": null
  }, {
    "url": "assets/index-CPm0K4tX.css",
    "revision": null
  }, {
    "url": "assets/index-BslmKH1n.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "2543dfb9e0e7d9bae282db52e5faaf5e"
  }, {
    "url": "favicon-16x16.png",
    "revision": "16b4e01aafaa2a6089019ee34fd56eab"
  }, {
    "url": "favicon-32x32.png",
    "revision": "29231980b4987f5caa8e74eb3fe4fcfd"
  }, {
    "url": "favicon.ico",
    "revision": "39f2d83c89a5ad5d74d08b1ca42285d4"
  }, {
    "url": "icon-192.png",
    "revision": "9ec9fb983481f536cf9605837cd685c3"
  }, {
    "url": "icon-512.png",
    "revision": "35f7fbfed751dc34a4125f085350cadb"
  }, {
    "url": "og-image.png",
    "revision": "b87c8de1be888c28b99dfe337804c1d6"
  }, {
    "url": "manifest.webmanifest",
    "revision": "af3eba90f5dd3b3c9ab754452a0c353c"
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
