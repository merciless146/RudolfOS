/* Rudolf OS 1.6.3.261129 (checklist V1, V3; devlink 000665-000669): the Native desktop's microphone, for MediaRecorder.
   WebKitGTK 2.52 makes MediaRecorder's audio profile from the track's sample rate, and a microphone opened with
   getUserMedia({audio: true}) reports none: the profile asked for "audio/x-raw, rate=0", encodebin2 found no stream it
   could make ("Couldn't find a compatible stream profile") and the recording was 0 bytes long, on Ubuntu's own WebKit as
   on the image. Asked with a sample rate (48 kHz, what the computers' microphones give, as an ideal, not a demand) the
   track has one and the recording has sound. This puts that rate into every getUserMedia that asks for sound and names
   none; one that names its own keeps it. Native only (rudolf-native's pages, at document start): Chromium needs nothing
   of the kind and is not changed. Shared with the image's capture check (iso/qt/webkit/capprobe163.c). GPL-2.0-or-later. */
#ifndef RUDOLF_CAPFIX_H
#define RUDOLF_CAPFIX_H
static const char CAPFIX_JS[] =
	"(function(){var md=navigator.mediaDevices;if(!md||!md.getUserMedia||md.__rudolfCapfix)return;"
	"var g=md.getUserMedia.bind(md);"
	"function fix(a){if(a===true)return{sampleRate:48000};"
	"if(a&&typeof a==='object'&&a.sampleRate===undefined){var b={};for(var k in a)b[k]=a[k];b.sampleRate=48000;return b}return a}"
	"md.getUserMedia=function(c){try{if(c&&c.audio){var d={};for(var k in c)d[k]=c[k];d.audio=fix(c.audio);c=d}}catch(e){}return g(c)};"
	"Object.defineProperty(md,'__rudolfCapfix',{value:1})})();";
#endif
