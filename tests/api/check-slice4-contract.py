from pathlib import Path
import re,hashlib,json
repo=Path(__file__).resolve().parents[2]
root=repo/'backend'
expected=json.loads(r'''{"../docs/design/iteration1/design/openapi.yaml":"c011da44ce27aba84dd7b41d1c66e55069ff151f","src/main/resources/db/migration/V1__init_schema.sql":"8f2fec6524154cb4b4ae78dd3bdd188925055bdd","src/main/resources/db/migration/V2__seed_reference_data.sql":"d1bb8715ce1a3334e498b1107045541e6cd06d37","src/main/resources/db/migration/V3__seed_development_data.sql":"cd8ce01484f6afd4279ac4fadc570a141a3ba19e","src/main/resources/db/migration/V4__fix_review_window_index.sql":"aac6709acd0acdccf7501271f468447d3ed575d9","src/main/resources/db/migration/V5__user_notification_settings.sql":"fc7ec59a4f8081f90b3566e7e545f8b153b03015"}''')
checks=[]
for rel,sha in expected.items():
 data=(root/rel).read_bytes().replace(b'\r\n',b'\n')
 actual=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
 assert actual==sha, rel+' frozen content changed'
 checks.append('Frozen: '+rel)
spec=(root/'../docs/design/iteration1/design/openapi.yaml').read_text(encoding='utf-8')
contract=re.findall(r'^\s+operationId:\s*(\w+)',spec,re.M)
controllers=root/'src/main/java/com/jc2001/campustrade/controller'
actual=[]
for p in controllers.glob('*.java'):
 actual+=re.findall(r'operationId\s*=\s*"([^"]+)"',p.read_text(encoding='utf-8'))
assert len(contract)==83 and len(actual)==83 and set(contract)==set(actual)
checks.append('83 controller operationIds match frozen OpenAPI')
slice_ids=[]
for name,count in [('Admin',17),('Report',3),('Review',3),('Notification',3)]:
 s=(controllers/(name+'Controller.java')).read_text(encoding='utf-8')
 ids=re.findall(r'operationId\s*=\s*"([^"]+)"',s);assert len(ids)==count
 assert 'throw new UnsupportedOperationException' not in s
 slice_ids+=ids
internal=(controllers/'InternalController.java').read_text(encoding='utf-8')
for name in ['runPenaltyAutoUnbanTask','runReviewWindowCloseTask']:
 assert 'tasks.'+name+'()' in internal
 slice_ids.append(name)
assert len(slice_ids)==28
checks.append('28 slice 4 operationIds delegated to implemented services')
base=root/'src/main/java/com/jc2001/campustrade'
for n in ['Review','Report','Penalty','Appeal','Notification','AuditLog']:
 assert (base/('entity/'+n+'Entity.java')).is_file()
 assert (base/('repository/'+n+'Repository.java')).is_file()
for n in ['Admin','Report','Review','Notification','InternalTask']:
 assert 'throw new UnsupportedOperationException' not in (base/('service/impl/'+n+'ServiceImpl.java')).read_text(encoding='utf-8')
checks.append('Six persistence projections/repositories present; no slice 4 placeholders')
tests=root/'src/test/java/com/jc2001/campustrade'
counts={p.name:len(re.findall(r'@Test\b',p.read_text(encoding='utf-8'))) for p in tests.glob('*AcceptanceTest.java')}
assert counts['Iteration4AcceptanceTest.java']==18
checks.append('Integration tests prepared (not executed): '+str(counts))
print('\n'.join(checks))
print('STATIC CONTRACT CHECK PASSED')
