"""Python 3 + jsonschema. Run python check_activity.py for tests, or pass one submission path."""
from pathlib import Path
import sys,json,copy,math
from jsonschema import Draft202012Validator
root=Path(__file__).resolve().parent
validator=Draft202012Validator(json.loads((root/'activity.schema.json').read_text(encoding='utf8')))
def pairs(rows):
 d={}
 for k,v in rows:
  if k in d:raise ValueError('duplicate key')
  d[k]=v
 return d
def assess(raw):
 try:
  d=json.loads(raw,object_pairs_hook=pairs)
  if not validator.is_valid(d):return '확인 필요',['파일 형식 또는 버전']
  missing=[]
  for k,v in d['activities'].items():
   if v['prediction'] is None:missing.append(k+' 예측')
   for name,x in v['observations'].items():
    if x is None:missing.append(k+' '+name)
    if isinstance(x,float) and not math.isfinite(x):raise ValueError('invalid number')
   if not v['reviewed_after_record']:missing.append(k+' 해설 확인')
   if v['self_check'] is None:missing.append(k+' 자기점검')
  if not (d['reflection'] or '').strip():missing.append('마무리')
  return ('일부 완료' if missing else '완료'),missing
 except (ValueError,TypeError,RecursionError,OverflowError):return '확인 필요',['파일 판독 오류']
def tests():
 a=(root/'example-complete.json').read_text(encoding='utf8')
 b=(root/'example-partial.json').read_text(encoding='utf8')
 cases=[(a,'완료'),(b,'일부 완료'),(a[:-5],'확인 필요'),('{"x":1,"x":2}','확인 필요')]
 for key,val,out in [('reflection','  ','일부 완료'),('submission_code','','확인 필요'),('schema_version','1.0','확인 필요'),('workbook_version','2.0.0','확인 필요')]:
  d=json.loads(a);d[key]=val;cases.append((json.dumps(d),out))
 for key,val in [('prediction',None),('reviewed_after_record',False),('self_check',None)]:
  d=json.loads(a);d['activities']['E01'][key]=val;cases.append((json.dumps(d),'일부 완료'))
 for x,out in [(0,'완료'),(-1,'완료'),(None,'일부 완료'),(float('nan'),'확인 필요'),('','확인 필요')]:
  d=json.loads(a);d['activities']['E04']['observations']['ex120']=x;cases.append((json.dumps(d),out))
 for raw,out in cases:assert assess(raw)[0]==out
 print(len(cases),'tests passed')
if __name__=='__main__':
 if len(sys.argv)==1:tests()
 else:
  try:print(assess(Path(sys.argv[1]).read_text(encoding='utf-8-sig')))
  except (OSError,UnicodeError):print('확인 필요','파일 판독 오류')