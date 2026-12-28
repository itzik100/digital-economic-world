"""Offline regression checks. No credentials or SDK needed."""
from unittest.mock import MagicMock, patch
import unittest
import preflight
from pathlib import Path
import json

class Pilot(unittest.TestCase):
    def test_template(self):
        body = Path(__file__).with_name('windows.yaml').read_text()
        for token in ['InstanceType: g5.xlarge', 'eu-north-1', 'AddMinutes(119)',
                      '/s /t 60', 'InstanceInitiatedShutdownBehavior: stop', '<persist>true']:
            self.assertIn(token, body)

    def test_wrong_region(self):
        with self.assertRaises(SystemExit):
            preflight.main('us-east-1')

    def test_matrix(self):
        for cpu, quota, zones, ok in [(4,0,1,False),(8,8,1,False),(4,4,0,False),(4,4,1,True)]:
            with self.subTest(cpu=cpu,quota=quota,zones=zones), patch.dict('sys.modules', boto3=MagicMock()):
                import boto3
                api = boto3.client.return_value
                api.describe_instance_types.return_value = dict(InstanceTypes=[dict(
                    VCpuInfo=dict(DefaultVCpus=cpu), GpuInfo=dict(Gpus=[dict(Name='A10G')]))])
                api.get_service_quota.return_value = dict(Quota=dict(Value=quota))
                api.describe_instance_type_offerings.return_value = dict(InstanceTypeOfferings=[dict(Location='eu-north-1a')]*zones)
                def page(ServiceCode, Filters):
                    unit = 'GB-Mo' if any(x['Value']=='gp3' for x in Filters) else 'Hrs'
                    dim = dict(unit=unit, beginRange='0',pricePerUnit=dict(USD='1'))
                    item = dict(product=dict(attributes=dict(usagetype='PublicIPv4:InUseAddress')),
                                terms=dict(OnDemand=dict(test=dict(priceDimensions=dict(test=dim)))))
                    return [dict(PriceList=[json.dumps(item)])]
                api.get_paginator.return_value.paginate.side_effect = page
                if ok:
                    preflight.main('eu-north-1')
                else:
                    with self.assertRaises(SystemExit):
                        preflight.main('eu-north-1')
                api.describe_instance_types.assert_called_once_with(InstanceTypes=['g5.xlarge'])
                self.assertEqual(api.get_paginator.call_count,3 if ok else 0)

if __name__ == '__main__':
    unittest.main()
