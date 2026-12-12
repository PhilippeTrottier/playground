## Compare text, without uploading it

Paste text into Original and Revised, or open two local UTF-8 text files. Changes appear automatically. Removed text is labeled with a minus and highlighted in rose; added text uses a plus and teal. Use ↑ and ↓ above the comparison to jump between changed sections. Press Enter again to keep moving.

Choose word highlights for small edits or line highlights for structural changes. Ignore spacing treats runs of spaces/tabs and leading/trailing spaces as equivalent, but preserves line boundaries and final-newline changes. Windows and Unix line endings are normalized for comparison. Narrow screens always use the inline view.

Only display settings are stored in the URL. Pasted text and imported files are never uploaded or saved to browser storage. Refreshing clears them. Share settings copies a link without either document. Copy report copies a readable comparison to the clipboard. Export downloads the same report as a text file; it is not an application-ready patch.

Each side supports up to 200,000 characters and 2,000 lines. Comparison runs in a worker and can be cancelled. Very large or radically different documents may exceed the work limit; compare a smaller section in that case. The matching algorithm comes from the BSD-licensed jsdiff library, bundled locally.


## Comparison library license

The comparison worker bundles jsdiff under the following license.

BSD 3-Clause License

Copyright (c) 2009-2015, Kevin Decker <kpdecker@gmail.com>
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its
   contributors may be used to endorse or promote products derived from
   this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
