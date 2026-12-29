"""Inspect the actual PNG. CRC detects mix-ups, not malicious changes."""
from pathlib import Path
import datetime, json, sys, zlib

def review(folder, answer):
    path = folder / 'Street500.json'
    data = json.loads(path.read_text(encoding='utf-8'))
    image = folder / 'Street500.png'
    def verify():
        if data['capture_id'] != folder.name or data['png_crc32'] != f'{zlib.crc32(image.read_bytes()):08x}':
            raise ValueError('PNG or capture ID mismatch')
    verify()
    if data['credits_review'] != 'pending':
        raise ValueError('Already reviewed')
    result = answer(image)
    if result not in ('yes', 'no'):
        raise ValueError('Expected yes or no. No changes made.')
    verify()
    data.update(credits_visible=result=='yes', credits_review='manual',
                reviewed_utc=datetime.datetime.now(datetime.timezone.utc).isoformat())
    tmp = path.with_suffix('.review.tmp')
    tmp.write_text(json.dumps(data, indent=2), encoding='utf-8')
    tmp.replace(path)
    return data['credits_visible']

if __name__ == '__main__':
    import os
    def inspect(image):
        os.startfile(str(image.resolve()))
        return input('Are Google branding AND dynamic credits visible and legible in this PNG? yes/no: ').strip().lower()
    if not review(Path(sys.argv[1]).resolve(), inspect):
        sys.exit('REJECTED: missing credits. Recapture.')
    print('Credits confirmed manually. Road and design approval still required.')
