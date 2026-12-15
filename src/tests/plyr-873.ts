// Relevant fields recorded from the two public JSON reads for track 873.
// No audio, artwork or live requests are needed by the tests.
const id = 'trk_tebyc5u5qafmrqdmdmdgbb6c.3mjd6uzs5h722';
const record = {
	uri: 'at://did:plc:tebyc5u5qafmrqdmdmdgbb6c/fm.plyr.track/3mjd6uzs5h722',
	cid: 'bafyreig5xqg6ajnlthazdr5hxk5uwqpbsnwx3kilsrazt5g5zeu7bw6mbq',
	revision: '3n4n4xyepeu2h'
};
export const track873 = {
	object: 'track',
	id,
	legacy_id: 873,
	record,
	metadata: { title: 'Changes', artist_name: 'eurocity.band', duration_seconds: 183 },
	access: {
		visibility: 'public',
		in_discovery: true,
		gate: null,
		space_uri: null,
		download_policy: 'open'
	},
	moderation: { self_labels: [], account_labels: [], operator_labels: [] }
};
export const playback873 = {
	object: 'playback',
	track_id: id,
	record,
	authorization: { audience: 'anonymous', status: 'granted' },
	availability: {
		status: 'available',
		space: null,
		artifact: {
			cid: 'bafkreihpjwplxhk7zf2tgs6gzr4unljh3xuxxl4q4qwuyw4fu4ywl7i364',
			media_type: 'audio/wav',
			byte_length: 32444456
		},
		delivery: {
			url: 'https://audio.plyr.fm/audio/ef4d9ebb9d5fc975.wav',
			media_type: 'wav',
			artifact_cid: null,
			source: 'authored_record',
			integrity: 'unverified'
		}
	}
};
