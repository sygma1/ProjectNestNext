import { Injectable, OnModuleDestroy } from '@nestjs/common';
import {
  CloudWatchClient,
  GetMetricDataCommand,
  type GetMetricDataCommandInput,
  type GetMetricDataCommandOutput,
} from '@aws-sdk/client-cloudwatch';
import {
  DescribeInstanceStatusCommand,
  EC2Client,
  type DescribeInstanceStatusCommandInput,
  type DescribeInstanceStatusCommandOutput,
} from '@aws-sdk/client-ec2';

export type CloudWatchMetricData = Pick<
  GetMetricDataCommandOutput,
  'MetricDataResults' | 'NextToken'
>;

export type Ec2InstanceStatuses = Pick<
  DescribeInstanceStatusCommandOutput,
  'InstanceStatuses'
>;

export interface CloudWatchMetricsClient {
  getMetricData(input: GetMetricDataCommandInput): Promise<CloudWatchMetricData>;
}

export interface Ec2StatusClient {
  describeInstanceStatus(
    input: DescribeInstanceStatusCommandInput,
  ): Promise<Ec2InstanceStatuses>;
}

@Injectable()
export class AwsMonitoringClients implements OnModuleDestroy {
  private readonly cloudWatchClients = new Map<string, CloudWatchClient>();
  private readonly ec2Clients = new Map<string, EC2Client>();

  cloudWatch(region: string): CloudWatchMetricsClient {
    let client = this.cloudWatchClients.get(region);
    if (!client) {
      client = new CloudWatchClient({ region });
      this.cloudWatchClients.set(region, client);
    }

    return {
      getMetricData: async (input) => {
        const output = await client.send(new GetMetricDataCommand(input));
        return {
          MetricDataResults: output.MetricDataResults,
          NextToken: output.NextToken,
        };
      },
    };
  }

  ec2(region: string): Ec2StatusClient {
    let client = this.ec2Clients.get(region);
    if (!client) {
      client = new EC2Client({ region });
      this.ec2Clients.set(region, client);
    }

    return {
      describeInstanceStatus: async (input) => {
        const output = await client.send(
          new DescribeInstanceStatusCommand(input),
        );
        return { InstanceStatuses: output.InstanceStatuses };
      },
    };
  }

  onModuleDestroy(): void {
    for (const client of this.cloudWatchClients.values()) client.destroy();
    for (const client of this.ec2Clients.values()) client.destroy();
  }
}
