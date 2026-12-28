#!/bin/bash
# Downloads the sources into the current folder (about 700 MB). Needs curl and poppler. Then run the three scripts here.
get() { mkdir -p "dl/$1"; [ -s "dl/$1/a.$3" ] || curl -sL --fail --retry 3 -m 300 -o "dl/$1/a.$3" "$2"; }
get percival https://theses.gla.ac.uk/4253/1/2013percivalphd.pdf pdf
get askenfelt https://www.speech.kth.se/qpsr/1982/1982_23_4_149-174.pdf pdf
pdftotext -layout dl/percival/a.pdf percival.txt
# Maestre 2013: from https://repositori.upf.edu/handle/10230/23667, by hand, into dl/maestre/a.pdf
B=https://theremin.music.uiowa.edu
for p in violin viola cello doublebass; do
	get "MIS$p" "$B/MIS$p.html" html
	mkdir -p "aiff/${p#double}"
	grep -oE 'href="[^"]+arco[^"]+\.aiff?"' "dl/MIS$p/a.html" | cut -d'"' -f2 | sort -u | while read -r f; do
		o="aiff/${p#double}/${f##*/}"; [ -s "$o" ] || curl -sL --fail --retry 3 -m 300 -o "$o" "$B/${f// /%20}"
	done
done
